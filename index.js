#!/usr/bin/env node

/**
 * Advanced Local Code Execution MCP Server
 * 
 * A comprehensive code execution environment that surpasses cloud-based alternatives
 * with local performance, unlimited capabilities, and future-ready extensibility.
 * 
 * Core Tools:
 * - bash_execution: Enhanced shell command execution with session persistence  
 * - file_editor: Advanced file manipulation with syntax highlighting and validation
 * - workspace_manager: Project isolation and file transfer capabilities
 * - environment_controller: Development environment management and templates
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';

import { spawn } from 'child_process';
import { promises as fs, createReadStream, createWriteStream } from 'fs';
import { join, dirname, basename, extname, resolve, relative } from 'path';
import { homedir, tmpdir, platform, arch } from 'os';
import { createHash, randomUUID } from 'crypto';
import { pipeline } from 'stream/promises';
import { EventEmitter } from 'events';

// ============================================================================
// CORE ARCHITECTURE & SESSION MANAGEMENT
// ============================================================================

class SessionManager extends EventEmitter {
  constructor() {
    super();
    this.sessions = new Map();
    this.workspaces = new Map();
    this.environments = new Map();
    this.config = {
      maxSessions: 50,
      sessionTimeout: 3600000, // 1 hour
      // Use a workspace root inside the current working directory to honor
      // sandbox/workspace-write environments.
      workspaceRoot: join(process.cwd(), '.code-execution', 'workspaces'),
      cleanupInterval: 300000, // 5 minutes
    };
    
    this.startCleanupTimer();
    this.ensureWorkspaceRoot();
  }

  async ensureWorkspaceRoot() {
    try {
      await fs.mkdir(this.config.workspaceRoot, { recursive: true });
    } catch (error) {
      console.error('Failed to create workspace root:', error);
    }
  }

  createSession(sessionId = null) {
    const id = sessionId || randomUUID();
    const workspaceId = randomUUID();
    const workspacePath = join(this.config.workspaceRoot, workspaceId);
    
    const session = {
      id,
      workspaceId,
      workspacePath,
      createdAt: Date.now(),
      lastUsed: Date.now(),
      commandCount: 0,
      backgroundJobs: new Map(),
      environment: {
        type: 'default',
        variables: { ...process.env },
        workingDirectory: workspacePath,
      },
      analytics: {
        totalCommands: 0,
        filesCreated: 0,
        filesModified: 0,
        totalExecutionTime: 0,
      }
    };

    this.sessions.set(id, session);
    this.workspaces.set(workspaceId, {
      id: workspaceId,
      path: workspacePath,
      sessionId: id,
      createdAt: Date.now(),
      files: new Map(),
      projects: new Map(),
    });

    this.emit('sessionCreated', session);
    return session;
  }

  getSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.lastUsed = Date.now();
    }
    return session;
  }

  terminateSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    // Clean up background jobs
    for (const [jobId, process] of session.backgroundJobs) {
      try {
        process.kill('SIGTERM');
      } catch (error) {
        try {
          process.kill('SIGKILL');
        } catch (killError) {
          console.warn(`Failed to kill process ${jobId}:`, killError);
        }
      }
    }

    this.sessions.delete(sessionId);
    this.workspaces.delete(session.workspaceId);
    this.emit('sessionTerminated', session);
    return true;
  }

  startCleanupTimer() {
    setInterval(() => {
      const now = Date.now();
      for (const [sessionId, session] of this.sessions) {
        if (now - session.lastUsed > this.config.sessionTimeout) {
          console.log(`Cleaning up expired session: ${sessionId}`);
          this.terminateSession(sessionId);
        }
      }
    }, this.config.cleanupInterval);
  }
}

// ============================================================================
// ADVANCED FILE EDITOR TOOL
// ============================================================================

class FileEditorTool {
  constructor(sessionManager) {
    this.sessionManager = sessionManager;
    this.supportedLanguages = new Set([
      'javascript', 'typescript', 'python', 'java', 'cpp', 'c', 'go', 
      'rust', 'php', 'ruby', 'swift', 'kotlin', 'scala', 'html', 'css',
      'json', 'yaml', 'xml', 'sql', 'shell', 'bash', 'markdown'
    ]);
  }

  async executeOperation(sessionId, operation, params) {
    const session = this.sessionManager.getSession(sessionId);
    if (!session) {
      throw new McpError(ErrorCode.InvalidRequest, `Session ${sessionId} not found`);
    }

    await this.ensureWorkspace(session);

    switch (operation) {
      case 'view':
        return await this.viewFile(session, params);
      case 'create':
        return await this.createFile(session, params);
      case 'str_replace':
        return await this.stringReplace(session, params);
      case 'edit_lines':
        return await this.editLines(session, params);
      case 'append':
        return await this.appendFile(session, params);
      case 'backup':
        return await this.backupFile(session, params);
      default:
        throw new McpError(ErrorCode.InvalidRequest, `Unknown file editor operation: ${operation}`);
    }
  }

  async ensureWorkspace(session) {
    try {
      await fs.mkdir(session.workspacePath, { recursive: true });
    } catch (error) {
      console.error('Failed to ensure workspace:', error);
    }
  }

  async viewFile(session, params) {
    const { path: filePath, startLine = 1, endLine = null } = params;
    const fullPath = this.resolvePath(session, filePath);
    
    try {
      const content = await fs.readFile(fullPath, 'utf-8');
      const lines = content.split('\n');
      const totalLines = lines.length;
      
      let displayLines = lines;
      let actualStartLine = startLine;
      let actualEndLine = endLine || totalLines;
      
      if (startLine > 1 || endLine) {
        actualStartLine = Math.max(1, startLine);
        actualEndLine = Math.min(totalLines, endLine || totalLines);
        displayLines = lines.slice(actualStartLine - 1, actualEndLine);
      }

      const fileType = this.detectFileType(fullPath);
      const displayContent = displayLines.join('\n');

      return {
        type: 'text_editor_code_execution_result',
        file_type: fileType,
        content: displayContent,
        numLines: displayLines.length,
        startLine: actualStartLine,
        totalLines,
        syntax_highlighted: this.supportedLanguages.has(fileType),
        metadata: {
          path: filePath,
          absolutePath: fullPath,
          size: content.length,
          lastModified: (await fs.stat(fullPath)).mtime.toISOString(),
        }
      };
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new McpError(ErrorCode.InvalidRequest, `File not found: ${filePath}`);
      }
      throw new McpError(ErrorCode.InternalError, `Failed to read file: ${error.message}`);
    }
  }

  async createFile(session, params) {
    const { path: filePath, file_text: content = '', overwrite = false } = params;
    const fullPath = this.resolvePath(session, filePath);
    
    try {
      // Check if file exists
      const exists = await fs.access(fullPath).then(() => true).catch(() => false);
      if (exists && !overwrite) {
        throw new McpError(ErrorCode.InvalidRequest, `File already exists: ${filePath}`);
      }

      // Ensure directory exists
      await fs.mkdir(dirname(fullPath), { recursive: true });
      
      // Create backup if file exists
      if (exists) {
        await this.createBackup(fullPath);
      }

      // Validate content if possible
      const fileType = this.detectFileType(fullPath);
      if (content) {
        this.validateContent(content, fileType);
      }

      await fs.writeFile(fullPath, content, 'utf-8');
      
      session.analytics.filesCreated++;
      
      return {
        type: 'text_editor_code_execution_result',
        is_file_update: exists,
        created: true,
        file_type: fileType,
        size: content.length,
        lines: content.split('\n').length,
        metadata: {
          path: filePath,
          absolutePath: fullPath,
          created_at: new Date().toISOString(),
        }
      };
    } catch (error) {
      throw new McpError(ErrorCode.InternalError, `Failed to create file: ${error.message}`);
    }
  }

  async stringReplace(session, params) {
    const { path: filePath, old_str, new_str, global = false } = params;
    const fullPath = this.resolvePath(session, filePath);
    
    try {
      const content = await fs.readFile(fullPath, 'utf-8');
      const lines = content.split('\n');
      
      // Find occurrences
      const occurrences = [];
      let newContent = content;
      
      if (global) {
        const regex = new RegExp(old_str.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&'), 'g');
        let match;
        while ((match = regex.exec(content)) !== null) {
          occurrences.push({
            index: match.index,
            line: content.substring(0, match.index).split('\n').length,
          });
        }
        newContent = content.replace(regex, new_str);
      } else {
        const index = content.indexOf(old_str);
        if (index === -1) {
          throw new McpError(ErrorCode.InvalidRequest, `String not found: ${old_str}`);
        }
        const line = content.substring(0, index).split('\n').length;
        occurrences.push({ index, line });
        newContent = content.replace(old_str, new_str);
      }

      // Create backup
      await this.createBackup(fullPath);
      
      // Write new content
      await fs.writeFile(fullPath, newContent, 'utf-8');
      
      // Generate diff
      const oldLines = content.split('\n');
      const newLines = newContent.split('\n');
      const diff = this.generateDiff(oldLines, newLines, occurrences);
      
      session.analytics.filesModified++;
      
      return {
        type: 'text_editor_code_execution_result',
        oldStart: occurrences[0]?.line || 1,
        oldLines: oldLines.length,
        newStart: occurrences[0]?.line || 1, 
        newLines: newLines.length,
        lines: diff,
        replacements_made: occurrences.length,
        metadata: {
          path: filePath,
          absolutePath: fullPath,
          modified_at: new Date().toISOString(),
        }
      };
    } catch (error) {
      if (error instanceof McpError) throw error;
      if (error.code === 'ENOENT') {
        throw new McpError(ErrorCode.InvalidRequest, `File not found: ${filePath}`);
      }
      throw new McpError(ErrorCode.InternalError, `Failed to replace string: ${error.message}`);
    }
  }

  async editLines(session, params) {
    const { path: filePath, start_line, end_line = null, new_content } = params;
    const fullPath = this.resolvePath(session, filePath);
    
    try {
      const content = await fs.readFile(fullPath, 'utf-8');
      const lines = content.split('\n');
      const totalLines = lines.length;
      
      const startIdx = Math.max(0, start_line - 1);
      const endIdx = end_line ? Math.min(totalLines, end_line) : startIdx + 1;
      
      // Create backup
      await this.createBackup(fullPath);
      
      // Replace lines
      const newLines = new_content.split('\n');
      const resultLines = [
        ...lines.slice(0, startIdx),
        ...newLines,
        ...lines.slice(endIdx)
      ];
      
      const newContent = resultLines.join('\n');
      await fs.writeFile(fullPath, newContent, 'utf-8');
      
      session.analytics.filesModified++;
      
      return {
        type: 'text_editor_code_execution_result',
        oldStart: start_line,
        oldLines: endIdx - startIdx,
        newStart: start_line,
        newLines: newLines.length,
        lines: this.generateEditDiff(lines, resultLines, startIdx, endIdx),
        metadata: {
          path: filePath,
          absolutePath: fullPath,
          modified_at: new Date().toISOString(),
        }
      };
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new McpError(ErrorCode.InvalidRequest, `File not found: ${filePath}`);
      }
      throw new McpError(ErrorCode.InternalError, `Failed to edit lines: ${error.message}`);
    }
  }

  async appendFile(session, params) {
    const { path: filePath, content, newline = true } = params;
    const fullPath = this.resolvePath(session, filePath);
    
    try {
      const textToAppend = newline ? `\\n${content}` : content;
      await fs.appendFile(fullPath, textToAppend, 'utf-8');
      
      const stats = await fs.stat(fullPath);
      session.analytics.filesModified++;
      
      return {
        type: 'text_editor_code_execution_result',
        appended: true,
        content_length: content.length,
        total_size: stats.size,
        metadata: {
          path: filePath,
          absolutePath: fullPath,
          modified_at: stats.mtime.toISOString(),
        }
      };
    } catch (error) {
      throw new McpError(ErrorCode.InternalError, `Failed to append to file: ${error.message}`);
    }
  }

  async backupFile(session, params) {
    const { path: filePath } = params;
    const fullPath = this.resolvePath(session, filePath);
    
    try {
      const backupPath = await this.createBackup(fullPath);
      return {
        type: 'text_editor_code_execution_result',
        backup_created: true,
        backup_path: relative(session.workspacePath, backupPath),
        absolute_backup_path: backupPath,
        metadata: {
          original_path: filePath,
          backup_timestamp: new Date().toISOString(),
        }
      };
    } catch (error) {
      throw new McpError(ErrorCode.InternalError, `Failed to create backup: ${error.message}`);
    }
  }

  resolvePath(session, filePath) {
    if (filePath.startsWith('/')) {
      // Absolute path - restrict to workspace for security
      return join(session.workspacePath, filePath.substring(1));
    }
    return join(session.workspacePath, filePath);
  }

  detectFileType(filePath) {
    const ext = extname(filePath).toLowerCase().substring(1);
    const typeMap = {
      js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
      py: 'python', java: 'java', cpp: 'cpp', c: 'c', h: 'c',
      go: 'go', rs: 'rust', php: 'php', rb: 'ruby',
      swift: 'swift', kt: 'kotlin', scala: 'scala',
      html: 'html', htm: 'html', css: 'css', scss: 'css',
      json: 'json', yml: 'yaml', yaml: 'yaml', xml: 'xml',
      sql: 'sql', sh: 'shell', bash: 'bash', md: 'markdown'
    };
    return typeMap[ext] || 'text';
  }

  validateContent(content, fileType) {
    // Basic validation for common file types
    try {
      switch (fileType) {
        case 'json':
          JSON.parse(content);
          break;
        case 'yaml':
        case 'yml':
          // Basic YAML validation would require a library
          break;
        // Add more validations as needed
      }
    } catch (error) {
      throw new McpError(ErrorCode.InvalidRequest, `Invalid ${fileType} content: ${error.message}`);
    }
  }

  async createBackup(filePath) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = `${filePath}.backup.${timestamp}`;
    await fs.copyFile(filePath, backupPath);
    return backupPath;
  }

  generateDiff(oldLines, newLines, occurrences) {
    // Simple diff generation - in a real implementation, use a proper diff library
    const diff = [];
    for (let i = 0; i < Math.max(oldLines.length, newLines.length); i++) {
      if (i < oldLines.length && i < newLines.length) {
        if (oldLines[i] !== newLines[i]) {
          diff.push(`-${oldLines[i]}`);
          diff.push(`+${newLines[i]}`);
        }
      } else if (i < oldLines.length) {
        diff.push(`-${oldLines[i]}`);
      } else {
        diff.push(`+${newLines[i]}`);
      }
    }
    return diff;
  }

  generateEditDiff(oldLines, newLines, startIdx, endIdx) {
    const diff = [];
    
    // Show context before
    const contextBefore = Math.max(0, startIdx - 2);
    for (let i = contextBefore; i < startIdx; i++) {
      diff.push(` ${oldLines[i]}`);
    }
    
    // Show removed lines
    for (let i = startIdx; i < endIdx; i++) {
      diff.push(`-${oldLines[i]}`);
    }
    
    // Show added lines
    const newContent = newLines.slice(startIdx, startIdx + (endIdx - startIdx));
    for (const line of newContent) {
      diff.push(`+${line}`);
    }
    
    // Show context after
    const contextAfter = Math.min(oldLines.length, endIdx + 2);
    for (let i = endIdx; i < contextAfter; i++) {
      diff.push(` ${oldLines[i]}`);
    }
    
    return diff;
  }
}

// ============================================================================
// ENHANCED BASH EXECUTION TOOL
// ============================================================================

class BashExecutionTool {
  constructor(sessionManager) {
    this.sessionManager = sessionManager;
  }

  async executeCommand(sessionId, command, options = {}) {
    const session = this.sessionManager.getSession(sessionId);
    if (!session) {
      throw new McpError(ErrorCode.InvalidRequest, `Session ${sessionId} not found`);
    }

    const {
      timeout = 30000,
      background = false,
      shell = process.env.SHELL || '/bin/sh',
      inheritEnv = true,
    } = options;

    const startTime = Date.now();

    try {
      await this.ensureWorkspace(session);

      // Basic security: block obviously dangerous commands and sensitive reads
      const lowerCommand = String(command || '').toLowerCase();
      const dangerousPatterns = [
        '/etc/passwd',
        '/etc/shadow',
        ' nc ',
        ' ncat ',
        ' socat ',
        ' curl ',
        ' wget ',
        ' ssh ',
        ' scp ',
        ' rsync ',
      ];
      if (dangerousPatterns.some((p) => lowerCommand.includes(p))) {
        throw new McpError(ErrorCode.InvalidRequest, 'Security: dangerous command blocked');
      }

      const env = inheritEnv 
        ? { ...process.env, ...session.environment.variables }
        : session.environment.variables;

      const childProcess = spawn(shell, ['-c', command], {
        cwd: session.workspacePath,
        env,
        stdio: background ? 'pipe' : 'pipe',
      });

      if (background) {
        const jobId = randomUUID();
        session.backgroundJobs.set(jobId, childProcess);
        
        childProcess.on('exit', () => {
          session.backgroundJobs.delete(jobId);
        });

        return {
          type: 'bash_code_execution_result',
          stdout: `Background job started with ID: ${jobId}`,
          stderr: '',
          return_code: 0,
          background: true,
          job_id: jobId,
          execution_time: Date.now() - startTime,
        };
      }

      let stdout = '';
      let stderr = '';

      childProcess.stdout?.on('data', (data) => {
        stdout += data.toString();
      });

      childProcess.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => {
          childProcess.kill('SIGKILL');
          reject(new Error('Command timed out'));
        }, timeout);
      });

      const exitPromise = new Promise((resolve) => {
        childProcess.on('exit', (code, signal) => {
          resolve({ code: code || 0, signal });
        });
      });

      const result = await Promise.race([exitPromise, timeoutPromise]);
      const executionTime = Date.now() - startTime;

      session.analytics.totalCommands++;
      session.analytics.totalExecutionTime += executionTime;
      session.commandCount++;

      // Check for environment variable exports and update session
      if (command.includes('export ') && result.code === 0) {
        const exportMatches = command.match(/export\s+([A-Za-z_][A-Za-z0-9_]*)=["']?([^"';\s]+)["']?/g);
        if (exportMatches) {
          exportMatches.forEach(exportCmd => {
            const match = exportCmd.match(/export\s+([A-Za-z_][A-Za-z0-9_]*)=["']?([^"';\s]+)["']?/);
            if (match) {
              const [, varName, varValue] = match;
              session.environment.variables[varName] = varValue;
            }
          });
        }
      }

      return {
        type: 'bash_code_execution_result',
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        return_code: result.code,
        execution_time: executionTime,
        signal: result.signal,
        command_count: session.commandCount,
        metadata: {
          session_id: sessionId,
          workspace_path: session.workspacePath,
          working_directory: session.workspacePath,
        }
      };
    } catch (error) {
      const executionTime = Date.now() - startTime;
      return {
        type: 'bash_code_execution_result',
        stdout: '',
        stderr: error.message,
        return_code: 1,
        execution_time: executionTime,
        error: true,
      };
    }
  }

  async ensureWorkspace(session) {
    try {
      await fs.mkdir(session.workspacePath, { recursive: true });
    } catch (error) {
      console.error('Failed to ensure workspace:', error);
    }
  }

  async listBackgroundJobs(sessionId) {
    const session = this.sessionManager.getSession(sessionId);
    if (!session) {
      throw new McpError(ErrorCode.InvalidRequest, `Session ${sessionId} not found`);
    }

    const jobs = Array.from(session.backgroundJobs.entries()).map(([jobId, process]) => ({
      job_id: jobId,
      pid: process.pid,
      killed: process.killed,
      connected: process.connected,
    }));

    return {
      type: 'bash_code_execution_result',
      stdout: JSON.stringify(jobs, null, 2),
      stderr: '',
      return_code: 0,
      background_jobs: jobs,
    };
  }

  async killBackgroundJob(sessionId, jobId) {
    const session = this.sessionManager.getSession(sessionId);
    if (!session) {
      throw new McpError(ErrorCode.InvalidRequest, `Session ${sessionId} not found`);
    }

    const process = session.backgroundJobs.get(jobId);
    if (!process) {
      throw new McpError(ErrorCode.InvalidRequest, `Background job ${jobId} not found`);
    }

    try {
      process.kill('SIGTERM');
      session.backgroundJobs.delete(jobId);
      
      return {
        type: 'bash_code_execution_result',
        stdout: `Background job ${jobId} terminated`,
        stderr: '',
        return_code: 0,
        job_killed: true,
        job_id: jobId,
      };
    } catch (error) {
      throw new McpError(ErrorCode.InternalError, `Failed to kill job: ${error.message}`);
    }
  }
}

// ============================================================================
// WORKSPACE MANAGER TOOL
// ============================================================================

class WorkspaceManagerTool {
  constructor(sessionManager) {
    this.sessionManager = sessionManager;
    this.maxFileSize = 10 * 1024 * 1024; // 10MB tighter limit per session
  }

  async executeOperation(sessionId, operation, params) {
    const session = this.sessionManager.getSession(sessionId);
    if (!session) {
      throw new McpError(ErrorCode.InvalidRequest, `Session ${sessionId} not found`);
    }

    await this.ensureWorkspace(session);

    switch (operation) {
      case 'upload_file':
        return await this.uploadFile(session, params);
      case 'download_file':
        return await this.downloadFile(session, params);
      case 'list_workspace':
        return await this.listWorkspace(session, params);
      case 'create_project':
        return await this.createProject(session, params);
      case 'switch_project':
        return await this.switchProject(session, params);
      case 'archive_project':
        return await this.archiveProject(session, params);
      case 'clean_workspace':
        return await this.cleanWorkspace(session, params);
      default:
        throw new McpError(ErrorCode.InvalidRequest, `Unknown workspace operation: ${operation}`);
    }
  }

  async ensureWorkspace(session) {
    try {
      await fs.mkdir(session.workspacePath, { recursive: true });
    } catch (error) {
      console.error('Failed to ensure workspace:', error);
    }
  }

  async uploadFile(session, params) {
    const { 
      file_path: filePath, 
      content, 
      encoding = 'utf-8', 
      overwrite = false,
      validate_size = true 
    } = params;
    
    if (validate_size && content.length > this.maxFileSize) {
      throw new McpError(ErrorCode.InvalidRequest, `File too large: ${content.length} bytes (max: ${this.maxFileSize})`);
    }

    const fullPath = this.resolvePath(session, filePath);
    
    try {
      // Check if file exists
      const exists = await fs.access(fullPath).then(() => true).catch(() => false);
      if (exists && !overwrite) {
        throw new McpError(ErrorCode.InvalidRequest, `File already exists: ${filePath}`);
      }

      // Ensure directory exists
      await fs.mkdir(dirname(fullPath), { recursive: true });
      
      // Validate JSON content for .json files (utf-8 only)
      if (typeof filePath === 'string' && filePath.toLowerCase().endsWith('.json') && encoding !== 'base64') {
        try {
          JSON.parse(content);
        } catch (e) {
          throw new McpError(ErrorCode.InvalidRequest, `Invalid json content: ${e.message}`);
        }
      }

      // Write file based on encoding
      if (encoding === 'base64') {
        const buffer = Buffer.from(content, 'base64');
        await fs.writeFile(fullPath, buffer);
      } else {
        await fs.writeFile(fullPath, content, encoding);
      }

      const stats = await fs.stat(fullPath);
      session.analytics.filesCreated++;

      return {
        type: 'workspace_manager_result',
        operation: 'upload_file',
        success: true,
        file_path: filePath,
        absolute_path: fullPath,
        size: stats.size,
        uploaded_at: stats.mtime.toISOString(),
        was_overwrite: exists,
      };
    } catch (error) {
      throw new McpError(ErrorCode.InternalError, `Failed to upload file: ${error.message}`);
    }
  }

  async downloadFile(session, params) {
    const { file_path: filePath, encoding = 'utf-8', chunk_size = null } = params;
    const fullPath = this.resolvePath(session, filePath);
    
    try {
      const stats = await fs.stat(fullPath);
      
      if (stats.size > this.maxFileSize && !chunk_size) {
        throw new McpError(ErrorCode.InvalidRequest, `File too large for download: ${stats.size} bytes. Use chunk_size parameter for large files.`);
      }

      let content;
      if (encoding === 'base64') {
        const buffer = await fs.readFile(fullPath);
        content = buffer.toString('base64');
      } else {
        content = await fs.readFile(fullPath, encoding);
      }

      return {
        type: 'workspace_manager_result',
        operation: 'download_file',
        success: true,
        file_path: filePath,
        absolute_path: fullPath,
        content,
        encoding,
        size: stats.size,
        last_modified: stats.mtime.toISOString(),
      };
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new McpError(ErrorCode.InvalidRequest, `File not found: ${filePath}`);
      }
      throw new McpError(ErrorCode.InternalError, `Failed to download file: ${error.message}`);
    }
  }

  async listWorkspace(session, params) {
    const { 
      path = '/', 
      recursive = false, 
      show_hidden = false,
      include_stats = true,
      max_depth = 10 
    } = params;
    
    const targetPath = this.resolvePath(session, path);
    
    try {
      const items = await this.scanDirectory(targetPath, {
        recursive,
        showHidden: show_hidden,
        includeStats: include_stats,
        maxDepth: max_depth,
        currentDepth: 0,
      });

      return {
        type: 'workspace_manager_result',
        operation: 'list_workspace',
        success: true,
        path,
        absolute_path: targetPath,
        items,
        total_items: items.length,
        scanned_at: new Date().toISOString(),
      };
    } catch (error) {
      throw new McpError(ErrorCode.InternalError, `Failed to list workspace: ${error.message}`);
    }
  }

  async scanDirectory(dirPath, options, currentPath = '') {
    const items = [];
    
    if (options.currentDepth >= options.maxDepth) {
      return items;
    }

    try {
      const entries = await fs.readdir(dirPath);
      
      for (const entry of entries) {
        if (!options.showHidden && entry.startsWith('.')) {
          continue;
        }

        const fullPath = join(dirPath, entry);
        const relativePath = join(currentPath, entry);
        const stats = options.includeStats ? await fs.stat(fullPath) : null;

        const item = {
          name: entry,
          path: relativePath,
          type: stats?.isDirectory() ? 'directory' : 'file',
        };

        if (stats && options.includeStats) {
          item.size = stats.size;
          item.modified = stats.mtime.toISOString();
          item.created = stats.birthtime.toISOString();
        }

        if (options.recursive && item.type === 'directory') {
          item.children = await this.scanDirectory(fullPath, {
            ...options,
            currentDepth: options.currentDepth + 1,
          }, relativePath);
        }

        items.push(item);
      }
    } catch (error) {
      console.error(`Failed to scan directory ${dirPath}:`, error);
    }

    return items;
  }

  async createProject(session, params) {
    const { 
      project_name: projectName, 
      template = 'empty',
      description = '',
    } = params;
    
    const projectPath = join(session.workspacePath, 'projects', projectName);
    
    try {
      // Check if project exists
      const exists = await fs.access(projectPath).then(() => true).catch(() => false);
      if (exists) {
        throw new McpError(ErrorCode.InvalidRequest, `Project already exists: ${projectName}`);
      }

      await fs.mkdir(projectPath, { recursive: true });
      
      // Create project structure based on template
      await this.createProjectTemplate(projectPath, template);
      
      // Create project metadata
      const metadata = {
        name: projectName,
        description,
        template,
        created_at: new Date().toISOString(),
        session_id: session.id,
      };
      
      await fs.writeFile(
        join(projectPath, '.project-meta.json'),
        JSON.stringify(metadata, null, 2)
      );

      return {
        type: 'workspace_manager_result',
        operation: 'create_project',
        success: true,
        project_name: projectName,
        project_path: projectPath,
        template,
        created_at: metadata.created_at,
      };
    } catch (error) {
      throw new McpError(ErrorCode.InternalError, `Failed to create project: ${error.message}`);
    }
  }

  async createProjectTemplate(projectPath, template) {
    const templates = {
      empty: async () => {
        await fs.writeFile(join(projectPath, 'README.md'), `# Project\\n\\nEmpty project template.\\n`);
      },
      python: async () => {
        await fs.mkdir(join(projectPath, 'src'), { recursive: true });
        await fs.writeFile(join(projectPath, 'main.py'), '#!/usr/bin/env python3\\n\\nif __name__ == "__main__":\\n    print("Hello, World!")\\n');
        await fs.writeFile(join(projectPath, 'requirements.txt'), '# Add your dependencies here\\n');
        await fs.writeFile(join(projectPath, 'README.md'), '# Python Project\\n\\n## Setup\\n\\n```bash\\npip install -r requirements.txt\\npython main.py\\n```\\n');
      },
      nodejs: async () => {
        await fs.mkdir(join(projectPath, 'src'), { recursive: true });
        await fs.writeFile(join(projectPath, 'package.json'), JSON.stringify({
          name: basename(projectPath),
          version: '1.0.0',
          main: 'src/index.js',
          scripts: {
            start: 'node src/index.js',
            dev: 'node --watch src/index.js'
          }
        }, null, 2));
        await fs.writeFile(join(projectPath, 'src/index.js'), 'console.log("Hello, World!");\\n');
        await fs.writeFile(join(projectPath, 'README.md'), '# Node.js Project\\n\\n## Setup\\n\\n```bash\\nnpm install\\nnpm start\\n```\\n');
      },
      // Add more templates as needed
    };

    const templateFn = templates[template] || templates.empty;
    await templateFn();
  }

  resolvePath(session, filePath) {
    if (filePath.startsWith('/')) {
      return join(session.workspacePath, filePath.substring(1));
    }
    return join(session.workspacePath, filePath);
  }
}

// ============================================================================
// ENVIRONMENT CONTROLLER TOOL
// ============================================================================

class EnvironmentControllerTool {
  constructor(sessionManager) {
    this.sessionManager = sessionManager;
    this.environments = new Map();
  }

  async executeOperation(sessionId, operation, params) {
    const session = this.sessionManager.getSession(sessionId);
    if (!session) {
      throw new McpError(ErrorCode.InvalidRequest, `Session ${sessionId} not found`);
    }

    switch (operation) {
      case 'create_env':
        return await this.createEnvironment(session, params);
      case 'list_envs':
        return await this.listEnvironments(session, params);
      case 'activate_env':
        return await this.activateEnvironment(session, params);
      case 'install_packages':
        return await this.installPackages(session, params);
      case 'export_env':
        return await this.exportEnvironment(session, params);
      case 'clone_env':
        return await this.cloneEnvironment(session, params);
      default:
        throw new McpError(ErrorCode.InvalidRequest, `Unknown environment operation: ${operation}`);
    }
  }

  async createEnvironment(session, params) {
    const { 
      env_name: envName, 
      env_type: envType = 'python',
      python_version = '3.11',
      node_version = '18',
      packages = []
    } = params;
    
    const envPath = join(session.workspacePath, 'environments', envName);
    
    try {
      const exists = await fs.access(envPath).then(() => true).catch(() => false);
      if (exists) {
        throw new McpError(ErrorCode.InvalidRequest, `Environment already exists: ${envName}`);
      }

      await fs.mkdir(envPath, { recursive: true });
      
      let setupResult;
      switch (envType) {
        case 'python':
          setupResult = await this.setupPythonEnvironment(envPath, python_version, packages);
          break;
        case 'nodejs':
          setupResult = await this.setupNodejsEnvironment(envPath, node_version, packages);
          break;
        case 'go':
          setupResult = await this.setupGoEnvironment(envPath, packages);
          break;
        default:
          throw new McpError(ErrorCode.InvalidRequest, `Unsupported environment type: ${envType}`);
      }

      const environment = {
        name: envName,
        type: envType,
        path: envPath,
        created_at: new Date().toISOString(),
        session_id: session.id,
        active: false,
        ...setupResult,
      };

      this.environments.set(`${session.id}:${envName}`, environment);

      return {
        type: 'environment_controller_result',
        operation: 'create_env',
        success: true,
        environment,
      };
    } catch (error) {
      throw new McpError(ErrorCode.InternalError, `Failed to create environment: ${error.message}`);
    }
  }

  async setupPythonEnvironment(envPath, pythonVersion, packages) {
    // This is a simplified implementation
    // In a real implementation, you'd use python -m venv or conda
    
    const venvPath = join(envPath, 'venv');
    const activationScript = platform() === 'win32' 
      ? join(venvPath, 'Scripts', 'activate.bat')
      : join(venvPath, 'bin', 'activate');

    // Create requirements.txt if packages provided
    if (packages.length > 0) {
      await fs.writeFile(
        join(envPath, 'requirements.txt'),
        packages.join('\\n') + '\\n'
      );
    }

    return {
      python_version: pythonVersion,
      venv_path: venvPath,
      activation_script: activationScript,
      packages_file: join(envPath, 'requirements.txt'),
    };
  }

  async setupNodejsEnvironment(envPath, nodeVersion, packages) {
    const packageJson = {
      name: basename(envPath),
      version: '1.0.0',
      dependencies: {},
    };

    // Add packages to package.json
    for (const pkg of packages) {
      packageJson.dependencies[pkg] = 'latest';
    }

    await fs.writeFile(
      join(envPath, 'package.json'),
      JSON.stringify(packageJson, null, 2)
    );

    return {
      node_version: nodeVersion,
      package_json: join(envPath, 'package.json'),
      node_modules: join(envPath, 'node_modules'),
    };
  }

  async setupGoEnvironment(envPath, packages) {
    const goMod = `module ${basename(envPath)}\\n\\ngo 1.21\\n`;
    
    await fs.writeFile(join(envPath, 'go.mod'), goMod);
    
    if (packages.length > 0) {
      // Create a simple main.go that imports the packages
      const imports = packages.map(pkg => `\\t_ "${pkg}"`).join('\\n');
      const mainGo = `package main\\n\\nimport (\\n${imports}\\n)\\n\\nfunc main() {\\n\\tprintln("Hello, Go!")\\n}\\n`;
      await fs.writeFile(join(envPath, 'main.go'), mainGo);
    }

    return {
      go_mod: join(envPath, 'go.mod'),
      go_sum: join(envPath, 'go.sum'),
    };
  }

  async listEnvironments(session, params) {
    const sessionEnvs = Array.from(this.environments.entries())
      .filter(([key]) => key.startsWith(`${session.id}:`))
      .map(([, env]) => env);

    return {
      type: 'environment_controller_result',
      operation: 'list_envs',
      success: true,
      environments: sessionEnvs,
      total_environments: sessionEnvs.length,
    };
  }

  async activateEnvironment(session, params) {
    const { env_name: envName } = params;
    const envKey = `${session.id}:${envName}`;
    const environment = this.environments.get(envKey);
    
    if (!environment) {
      throw new McpError(ErrorCode.InvalidRequest, `Environment not found: ${envName}`);
    }

    // Deactivate current environment
    for (const [key, env] of this.environments.entries()) {
      if (key.startsWith(`${session.id}:`)) {
        env.active = false;
      }
    }

    // Activate new environment
    environment.active = true;
    
    // Update session environment variables
    session.environment.type = environment.type;
    session.environment.workingDirectory = environment.path;
    
    switch (environment.type) {
      case 'python':
        session.environment.variables.VIRTUAL_ENV = environment.venv_path;
        session.environment.variables.PATH = `${join(environment.venv_path, 'bin')}:${session.environment.variables.PATH}`;
        break;
      case 'nodejs':
        session.environment.variables.NODE_PATH = environment.node_modules;
        break;
      case 'go':
        session.environment.variables.GOPATH = environment.path;
        break;
    }

    return {
      type: 'environment_controller_result',
      operation: 'activate_env',
      success: true,
      activated_environment: environment,
      updated_variables: Object.keys(session.environment.variables),
    };
  }
}

// ============================================================================
// MAIN MCP SERVER IMPLEMENTATION
// ============================================================================

class CodeExecutionMCPServer {
  constructor() {
    this.sessionManager = new SessionManager();
    this.fileEditor = new FileEditorTool(this.sessionManager);
    this.bashExecution = new BashExecutionTool(this.sessionManager);
    this.workspaceManager = new WorkspaceManagerTool(this.sessionManager);
    this.environmentController = new EnvironmentControllerTool(this.sessionManager);
    
    this.server = new Server(
      {
        name: 'code-execution-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupTools();
    this.setupHandlers();
  }

  setupTools() {
    // Define available tools
    this.tools = [
      {
        name: 'bash_execution',
        description: 'Execute shell commands with session persistence and advanced process management',
        inputSchema: {
          type: 'object',
          properties: {
            session_id: { type: 'string', description: 'Session identifier for persistent execution context' },
            command: { type: 'string', description: 'Shell command to execute' },
            timeout: { type: 'number', description: 'Command timeout in milliseconds (default: 30000)' },
            background: { type: 'boolean', description: 'Run command in background (default: false)' },
            shell: { type: 'string', description: 'Shell to use (default: /bin/bash)' },
          },
          required: ['command'],
        },
      },
      {
        name: 'file_editor',
        description: 'Advanced file manipulation with syntax highlighting, validation, and backup support',
        inputSchema: {
          type: 'object',
          properties: {
            session_id: { type: 'string', description: 'Session identifier for workspace context' },
            operation: { 
              type: 'string', 
              enum: ['view', 'create', 'str_replace', 'edit_lines', 'append', 'backup'],
              description: 'File operation to perform' 
            },
            path: { type: 'string', description: 'File path relative to workspace' },
            content: { type: 'string', description: 'File content (for create/append operations)' },
            file_text: { type: 'string', description: 'File content (alias for content)' },
            old_str: { type: 'string', description: 'String to find and replace' },
            new_str: { type: 'string', description: 'Replacement string' },
            start_line: { type: 'number', description: 'Starting line number (1-based)' },
            end_line: { type: 'number', description: 'Ending line number (1-based)' },
            new_content: { type: 'string', description: 'New content for line editing' },
            global: { type: 'boolean', description: 'Replace all occurrences (default: false)' },
            overwrite: { type: 'boolean', description: 'Overwrite existing file (default: false)' },
          },
          required: ['operation'],
        },
      },
      {
        name: 'workspace_manager',
        description: 'Manage isolated project workspaces with file transfer and organization capabilities',
        inputSchema: {
          type: 'object',
          properties: {
            session_id: { type: 'string', description: 'Session identifier for workspace context' },
            operation: {
              type: 'string',
              enum: ['upload_file', 'download_file', 'list_workspace', 'create_project', 'switch_project', 'archive_project'],
              description: 'Workspace operation to perform'
            },
            file_path: { type: 'string', description: 'File path for upload/download operations' },
            content: { type: 'string', description: 'File content for upload' },
            encoding: { type: 'string', enum: ['utf-8', 'base64'], description: 'Content encoding (default: utf-8)' },
            path: { type: 'string', description: 'Directory path to list (default: /)' },
            recursive: { type: 'boolean', description: 'List directories recursively (default: false)' },
            project_name: { type: 'string', description: 'Name for new project' },
            template: { type: 'string', enum: ['empty', 'python', 'nodejs', 'go'], description: 'Project template (default: empty)' },
          },
          required: ['operation'],
        },
      },
      {
        name: 'environment_controller',
        description: 'Create and manage development environments with package management and isolation',
        inputSchema: {
          type: 'object',
          properties: {
            session_id: { type: 'string', description: 'Session identifier for environment context' },
            operation: {
              type: 'string',
              enum: ['create_env', 'list_envs', 'activate_env', 'install_packages', 'export_env', 'clone_env'],
              description: 'Environment operation to perform'
            },
            env_name: { type: 'string', description: 'Environment name' },
            env_type: { type: 'string', enum: ['python', 'nodejs', 'go'], description: 'Environment type (default: python)' },
            python_version: { type: 'string', description: 'Python version (default: 3.11)' },
            node_version: { type: 'string', description: 'Node.js version (default: 18)' },
            packages: { type: 'array', items: { type: 'string' }, description: 'Packages to install' },
          },
          required: ['operation'],
        },
      }
    ];
  }

  setupHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: this.tools,
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      
      try {
        // Get or create session
        const sessionId = args.session_id || 'default';
        let session = this.sessionManager.getSession(sessionId);
        if (!session) {
          session = this.sessionManager.createSession(sessionId);
        }

        let result;
        
        switch (name) {
          case 'bash_execution':
            if (args.operation === 'list_jobs') {
              result = await this.bashExecution.listBackgroundJobs(sessionId);
            } else if (args.operation === 'kill_job') {
              result = await this.bashExecution.killBackgroundJob(sessionId, args.job_id);
            } else {
              result = await this.bashExecution.executeCommand(sessionId, args.command, {
                timeout: args.timeout,
                background: args.background,
                shell: args.shell,
              });
            }
            break;

          case 'file_editor':
            result = await this.fileEditor.executeOperation(sessionId, args.operation, args);
            break;

          case 'workspace_manager':
            result = await this.workspaceManager.executeOperation(sessionId, args.operation, args);
            break;

          case 'environment_controller':
            result = await this.environmentController.executeOperation(sessionId, args.operation, args);
            break;

          default:
            throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
        }

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (error) {
        if (error instanceof McpError) {
          throw error;
        }
        
        throw new McpError(
          ErrorCode.InternalError,
          `Tool execution failed: ${error.message}`
        );
      }
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    
    console.error('Code Execution MCP Server running on stdio');
    console.error('Available tools: bash_execution, file_editor, workspace_manager, environment_controller');
  }
}

// ============================================================================
// SERVER STARTUP
// ============================================================================

async function main() {
  try {
    const server = new CodeExecutionMCPServer();
    await server.run();
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.error('Server shutting down...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.error('Server shutting down...');
  process.exit(0);
});

if (process.argv[1] === new URL(import.meta.url).pathname) {
  main().catch((error) => {
    console.error('Server error:', error);
    process.exit(1);
  });
}

export default CodeExecutionMCPServer;
