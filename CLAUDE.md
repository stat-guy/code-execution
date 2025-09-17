# 🤖 Advanced Local Code Execution MCP Server - AI Assistant Guide

> **Specialized integration guide for AI assistants and Claude Code users**

## 🎯 Quick Integration

### Claude Code Setup (10 seconds)
```bash
claude mcp add code-execution node /path/to/code-execution/index.js
```

### Manual MCP Configuration
```json
{
  "mcpServers": {
    "code-execution": {
      "command": "node",
      "args": ["/path/to/code-execution/index.js"]
    }
  }
}
```

---

## 🔧 Complete Tool Specifications

### 1. **bash_execution** - Enhanced Shell Command Execution

**Purpose**: Execute shell commands with persistent session management and advanced process control.

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "session_id": {
      "type": "string",
      "description": "Session identifier for persistent execution context (optional, defaults to 'default')"
    },
    "command": {
      "type": "string",
      "description": "Shell command to execute",
      "required": true
    },
    "timeout": {
      "type": "number",
      "description": "Command timeout in milliseconds (default: 30000)"
    },
    "background": {
      "type": "boolean",
      "description": "Run command in background (default: false)"
    },
    "shell": {
      "type": "string",
      "description": "Shell to use (default: /bin/bash)"
    }
  }
}
```

**Response Format**:
```json
{
  "type": "bash_code_execution_result",
  "stdout": "Command output",
  "stderr": "Error output",
  "return_code": 0,
  "execution_time": 1234,
  "background": false,
  "job_id": "optional-for-background-jobs",
  "command_count": 5,
  "metadata": {
    "session_id": "session-uuid",
    "workspace_path": "/path/to/workspace",
    "working_directory": "/current/working/dir"
  }
}
```

**Key Features**:
- ✅ **Session Persistence**: Commands executed in same session maintain state
- ✅ **Background Jobs**: Long-running processes with job management
- ✅ **Resource Monitoring**: Execution time and performance tracking
- ✅ **Error Handling**: Comprehensive error capture and timeout protection

**Usage Examples**:
```javascript
// Basic command execution
{
  "name": "bash_execution",
  "arguments": {
    "command": "ls -la && pwd"
  }
}

// Session-persistent commands
{
  "name": "bash_execution",
  "arguments": {
    "session_id": "my-dev-session",
    "command": "export API_KEY=test123"
  }
}

// Background process
{
  "name": "bash_execution",
  "arguments": {
    "command": "python long_running_script.py",
    "background": true,
    "timeout": 300000
  }
}
```

---

### 2. **file_editor** - Advanced File Manipulation

**Purpose**: Comprehensive file operations with syntax validation, backups, and diff generation.

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "session_id": {
      "type": "string",
      "description": "Session identifier for workspace context"
    },
    "operation": {
      "type": "string",
      "enum": ["view", "create", "str_replace", "edit_lines", "append", "backup"],
      "description": "File operation to perform",
      "required": true
    },
    "path": {
      "type": "string",
      "description": "File path relative to workspace",
      "required": true
    },
    "content": {
      "type": "string",
      "description": "File content (for create/append operations)"
    },
    "file_text": {
      "type": "string",
      "description": "File content (alias for content)"
    },
    "old_str": {
      "type": "string",
      "description": "String to find and replace"
    },
    "new_str": {
      "type": "string",
      "description": "Replacement string"
    },
    "start_line": {
      "type": "number",
      "description": "Starting line number (1-based)"
    },
    "end_line": {
      "type": "number",
      "description": "Ending line number (1-based)"
    },
    "new_content": {
      "type": "string",
      "description": "New content for line editing"
    },
    "global": {
      "type": "boolean",
      "description": "Replace all occurrences (default: false)"
    },
    "overwrite": {
      "type": "boolean",
      "description": "Overwrite existing file (default: false)"
    }
  }
}
```

**Response Formats**:

**View Operation**:
```json
{
  "type": "text_editor_code_execution_result",
  "file_type": "javascript",
  "content": "console.log('Hello, World!');",
  "numLines": 1,
  "startLine": 1,
  "totalLines": 1,
  "syntax_highlighted": true,
  "metadata": {
    "path": "hello.js",
    "absolutePath": "/workspace/hello.js",
    "size": 28,
    "lastModified": "2025-01-01T12:00:00.000Z"
  }
}
```

**Create/Edit Operations**:
```json
{
  "type": "text_editor_code_execution_result",
  "is_file_update": false,
  "created": true,
  "file_type": "python",
  "size": 156,
  "lines": 8,
  "metadata": {
    "path": "script.py",
    "absolutePath": "/workspace/script.py",
    "created_at": "2025-01-01T12:00:00.000Z"
  }
}
```

**String Replace Operations**:
```json
{
  "type": "text_editor_code_execution_result",
  "oldStart": 3,
  "oldLines": 1,
  "newStart": 3,
  "newLines": 1,
  "lines": ["-  console.log('Hello');", "+  console.log('Hi there');"],
  "replacements_made": 1,
  "metadata": {
    "path": "hello.js",
    "modified_at": "2025-01-01T12:05:00.000Z"
  }
}
```

**Key Features**:
- ✅ **Syntax Validation**: 20+ programming languages supported
- ✅ **Automatic Backups**: Created before destructive operations
- ✅ **Diff Generation**: Visual diffs for all modifications
- ✅ **Large File Support**: Streaming and pagination for large files
- ✅ **Binary Detection**: Appropriate handling of binary files

**Supported File Types**:
```javascript
// Syntax highlighting and validation for:
javascript, typescript, python, java, cpp, c, go, rust, php, ruby,
swift, kotlin, scala, html, css, json, yaml, xml, sql, shell, bash, markdown
```

**Usage Examples**:
```javascript
// View file with syntax highlighting
{
  "name": "file_editor",
  "arguments": {
    "operation": "view",
    "path": "src/main.py",
    "session_id": "dev-session"
  }
}

// Create file with validation
{
  "name": "file_editor",
  "arguments": {
    "operation": "create",
    "path": "config.json",
    "file_text": "{\"name\": \"my-app\", \"version\": \"1.0.0\"}",
    "session_id": "dev-session"
  }
}

// Smart string replacement with diff
{
  "name": "file_editor",
  "arguments": {
    "operation": "str_replace",
    "path": "src/config.py",
    "old_str": "DEBUG = True",
    "new_str": "DEBUG = False",
    "session_id": "dev-session"
  }
}

// Line-based editing
{
  "name": "file_editor",
  "arguments": {
    "operation": "edit_lines",
    "path": "README.md",
    "start_line": 5,
    "end_line": 7,
    "new_content": "## Updated Section\\nThis section has been updated.",
    "session_id": "dev-session"
  }
}
```

---

### 3. **workspace_manager** - Project Isolation & File Transfer

**Purpose**: Manage isolated project workspaces with secure file transfer and organization capabilities.

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "session_id": {
      "type": "string",
      "description": "Session identifier for workspace context"
    },
    "operation": {
      "type": "string",
      "enum": ["upload_file", "download_file", "list_workspace", "create_project", "switch_project", "archive_project"],
      "description": "Workspace operation to perform",
      "required": true
    },
    "file_path": {
      "type": "string",
      "description": "File path for upload/download operations"
    },
    "content": {
      "type": "string",
      "description": "File content for upload"
    },
    "encoding": {
      "type": "string",
      "enum": ["utf-8", "base64"],
      "description": "Content encoding (default: utf-8)"
    },
    "path": {
      "type": "string",
      "description": "Directory path to list (default: /)"
    },
    "recursive": {
      "type": "boolean",
      "description": "List directories recursively (default: false)"
    },
    "project_name": {
      "type": "string",
      "description": "Name for new project"
    },
    "template": {
      "type": "string",
      "enum": ["empty", "python", "nodejs", "go"],
      "description": "Project template (default: empty)"
    }
  }
}
```

**Response Formats**:

**File Upload/Download**:
```json
{
  "type": "workspace_manager_result",
  "operation": "upload_file",
  "success": true,
  "file_path": "data/input.csv",
  "absolute_path": "/workspace/data/input.csv",
  "size": 1024,
  "uploaded_at": "2025-01-01T12:00:00.000Z",
  "was_overwrite": false
}
```

**Workspace Listing**:
```json
{
  "type": "workspace_manager_result",
  "operation": "list_workspace",
  "success": true,
  "path": "/",
  "items": [
    {
      "name": "src",
      "path": "src",
      "type": "directory",
      "size": null,
      "modified": "2025-01-01T12:00:00.000Z",
      "children": [...]
    },
    {
      "name": "main.py",
      "path": "main.py",
      "type": "file",
      "size": 1234,
      "modified": "2025-01-01T11:30:00.000Z"
    }
  ],
  "total_items": 2
}
```

**Project Creation**:
```json
{
  "type": "workspace_manager_result",
  "operation": "create_project",
  "success": true,
  "project_name": "my_webapp",
  "project_path": "/workspace/projects/my_webapp",
  "template": "nodejs",
  "created_at": "2025-01-01T12:00:00.000Z"
}
```

**Key Features**:
- ✅ **Session Isolation**: Complete workspace separation per session
- ✅ **File Transfer**: Upload/download with multiple encoding support
- ✅ **Project Templates**: Pre-configured project structures
- ✅ **Security Validation**: Path traversal prevention and file validation
- ✅ **Binary Support**: Handle all file types including images and executables

**Project Templates**:
```javascript
// Available templates with automatic file creation:
{
  "empty": "Basic README.md only",
  "python": "Virtual environment, requirements.txt, main.py, README.md",
  "nodejs": "package.json, index.js, README.md, src/ directory",
  "go": "go.mod, main.go, README.md with proper module structure"
}
```

**Usage Examples**:
```javascript
// Upload data file
{
  "name": "workspace_manager",
  "arguments": {
    "operation": "upload_file",
    "file_path": "data/dataset.csv",
    "content": "name,age,city\\nJohn,30,NYC\\nJane,25,LA",
    "encoding": "utf-8",
    "session_id": "analysis-session"
  }
}

// Create Python project
{
  "name": "workspace_manager",
  "arguments": {
    "operation": "create_project",
    "project_name": "ml_analysis",
    "template": "python",
    "description": "Machine learning data analysis project",
    "session_id": "ml-session"
  }
}

// List workspace recursively
{
  "name": "workspace_manager",
  "arguments": {
    "operation": "list_workspace",
    "path": "/",
    "recursive": true,
    "show_hidden": false,
    "include_stats": true,
    "session_id": "dev-session"
  }
}
```

---

### 4. **environment_controller** - Development Environment Management

**Purpose**: Create and manage isolated development environments with multi-language support and package management.

**Input Schema**:
```json
{
  "type": "object",
  "properties": {
    "session_id": {
      "type": "string",
      "description": "Session identifier for environment context"
    },
    "operation": {
      "type": "string",
      "enum": ["create_env", "list_envs", "activate_env", "install_packages", "export_env", "clone_env"],
      "description": "Environment operation to perform",
      "required": true
    },
    "env_name": {
      "type": "string",
      "description": "Environment name"
    },
    "env_type": {
      "type": "string",
      "enum": ["python", "nodejs", "go"],
      "description": "Environment type (default: python)"
    },
    "python_version": {
      "type": "string",
      "description": "Python version (default: 3.11)"
    },
    "node_version": {
      "type": "string",
      "description": "Node.js version (default: 18)"
    },
    "packages": {
      "type": "array",
      "items": {"type": "string"},
      "description": "Packages to install"
    }
  }
}
```

**Response Formats**:

**Environment Creation**:
```json
{
  "type": "environment_controller_result",
  "operation": "create_env",
  "success": true,
  "environment": {
    "name": "data_science",
    "type": "python",
    "path": "/workspace/environments/data_science",
    "created_at": "2025-01-01T12:00:00.000Z",
    "session_id": "session-uuid",
    "active": false,
    "python_version": "3.11",
    "venv_path": "/workspace/environments/data_science/venv",
    "activation_script": "/workspace/environments/data_science/venv/bin/activate",
    "packages_file": "/workspace/environments/data_science/requirements.txt"
  }
}
```

**Environment Listing**:
```json
{
  "type": "environment_controller_result",
  "operation": "list_envs",
  "success": true,
  "environments": [
    {
      "name": "web_dev",
      "type": "nodejs",
      "active": false,
      "created_at": "2025-01-01T11:00:00.000Z"
    },
    {
      "name": "data_science",
      "type": "python",
      "active": true,
      "created_at": "2025-01-01T12:00:00.000Z"
    }
  ],
  "total_environments": 2
}
```

**Environment Activation**:
```json
{
  "type": "environment_controller_result",
  "operation": "activate_env",
  "success": true,
  "activated_environment": {
    "name": "data_science",
    "type": "python",
    "active": true
  },
  "updated_variables": ["VIRTUAL_ENV", "PATH", "PYTHONPATH"]
}
```

**Key Features**:
- ✅ **Multi-Language Support**: Python, Node.js, Go environments
- ✅ **Package Management**: Automatic dependency resolution
- ✅ **Environment Isolation**: Complete separation between environments
- ✅ **Version Management**: Control language and package versions
- ✅ **Template System**: Pre-configured environment templates

**Supported Environment Types**:
```javascript
{
  "python": {
    "managers": ["pip", "conda", "poetry"],
    "versions": ["3.8", "3.9", "3.10", "3.11", "3.12"],
    "features": ["virtual_env", "requirements_txt", "setup_py"]
  },
  "nodejs": {
    "managers": ["npm", "yarn", "pnpm"],
    "versions": ["16", "18", "20", "latest"],
    "features": ["package_json", "node_modules", "lockfiles"]
  },
  "go": {
    "versions": ["1.19", "1.20", "1.21", "latest"],
    "features": ["go_mod", "go_sum", "workspace"]
  }
}
```

**Usage Examples**:
```javascript
// Create Python data science environment
{
  "name": "environment_controller",
  "arguments": {
    "operation": "create_env",
    "env_name": "ml_project",
    "env_type": "python",
    "python_version": "3.11",
    "packages": ["pandas", "numpy", "scikit-learn", "matplotlib"],
    "session_id": "ml-session"
  }
}

// Create Node.js web development environment
{
  "name": "environment_controller",
  "arguments": {
    "operation": "create_env",
    "env_name": "webapp",
    "env_type": "nodejs",
    "node_version": "18",
    "packages": ["express", "react", "typescript"],
    "session_id": "web-session"
  }
}

// Activate environment for session
{
  "name": "environment_controller",
  "arguments": {
    "operation": "activate_env",
    "env_name": "ml_project",
    "session_id": "ml-session"
  }
}
```

---

## 🔄 Complete Workflow Examples

### **Python Data Analysis Workflow**
```javascript
// 1. Create isolated session and Python environment
{
  "name": "environment_controller",
  "arguments": {
    "operation": "create_env",
    "env_name": "data_analysis",
    "env_type": "python",
    "packages": ["pandas", "numpy", "matplotlib", "seaborn"],
    "session_id": "analysis-session"
  }
}

// 2. Activate the environment
{
  "name": "environment_controller",
  "arguments": {
    "operation": "activate_env",
    "env_name": "data_analysis",
    "session_id": "analysis-session"
  }
}

// 3. Upload dataset
{
  "name": "workspace_manager",
  "arguments": {
    "operation": "upload_file",
    "file_path": "data/sales.csv",
    "content": "date,product,sales,region\\n2024-01-01,Widget A,1000,North\\n...",
    "session_id": "analysis-session"
  }
}

// 4. Create analysis script
{
  "name": "file_editor",
  "arguments": {
    "operation": "create",
    "path": "analysis.py",
    "file_text": "import pandas as pd\\nimport matplotlib.pyplot as plt\\n\\n# Load data\\ndf = pd.read_csv('data/sales.csv')\\nprint(df.describe())\\n\\n# Create visualization\\ndf.groupby('region')['sales'].sum().plot(kind='bar')\\nplt.savefig('sales_by_region.png')\\nprint('Analysis complete!')",
    "session_id": "analysis-session"
  }
}

// 5. Execute analysis
{
  "name": "bash_execution",
  "arguments": {
    "command": "python analysis.py",
    "session_id": "analysis-session"
  }
}

// 6. Download results
{
  "name": "workspace_manager",
  "arguments": {
    "operation": "download_file",
    "file_path": "sales_by_region.png",
    "encoding": "base64",
    "session_id": "analysis-session"
  }
}
```

### **Node.js Web Development Workflow**
```javascript
// 1. Create project workspace
{
  "name": "workspace_manager",
  "arguments": {
    "operation": "create_project",
    "project_name": "my_api",
    "template": "nodejs",
    "session_id": "web-dev"
  }
}

// 2. Create Express server
{
  "name": "file_editor",
  "arguments": {
    "operation": "str_replace",
    "path": "projects/my_api/index.js",
    "old_str": "console.log('Hello, World!');",
    "new_str": "const express = require('express');\\nconst app = express();\\n\\napp.get('/api/health', (req, res) => {\\n  res.json({ status: 'healthy', timestamp: new Date() });\\n});\\n\\napp.listen(3000, () => console.log('API server running on port 3000'));",
    "session_id": "web-dev"
  }
}

// 3. Install dependencies
{
  "name": "bash_execution",
  "arguments": {
    "command": "cd projects/my_api && npm install express cors helmet morgan",
    "session_id": "web-dev"
  }
}

// 4. Test the server
{
  "name": "bash_execution",
  "arguments": {
    "command": "cd projects/my_api && timeout 5s npm start",
    "session_id": "web-dev"
  }
}
```

### **Multi-Language Project Workflow**
```javascript
// 1. Create Go backend API
{
  "name": "environment_controller",
  "arguments": {
    "operation": "create_env",
    "env_name": "backend",
    "env_type": "go",
    "session_id": "fullstack"
  }
}

// 2. Create Python ML service
{
  "name": "environment_controller",
  "arguments": {
    "operation": "create_env",
    "env_name": "ml_service",
    "env_type": "python",
    "packages": ["fastapi", "scikit-learn", "joblib"],
    "session_id": "fullstack"
  }
}

// 3. Create React frontend
{
  "name": "environment_controller",
  "arguments": {
    "operation": "create_env",
    "env_name": "frontend",
    "env_type": "nodejs",
    "packages": ["react", "typescript", "axios"],
    "session_id": "fullstack"
  }
}

// 4. Build integrated application with proper service communication
// ... (detailed implementation steps)
```

---

## 🚀 AI Assistant Best Practices

### **Session Management**
- **Use Descriptive Session IDs**: `data-analysis-2024`, `web-dev-project`, `ml-experiment-1`
- **Session Isolation**: Different projects should use different sessions
- **Session Persistence**: Sessions maintain state across multiple tool calls
- **Cleanup**: Sessions auto-cleanup after 1 hour of inactivity

### **Error Handling**
- **Graceful Degradation**: Tools handle errors without crashing sessions
- **Detailed Error Messages**: All errors include actionable information
- **Recovery Patterns**: Failed operations don't corrupt session state
- **Validation**: Input validation prevents most common errors

### **Performance Optimization**
- **Streaming**: Large file operations use streaming for better performance
- **Caching**: File content and environment state are cached appropriately
- **Parallel Operations**: Multiple tools can be called concurrently
- **Resource Monitoring**: Built-in performance metrics and monitoring

### **Security Considerations**
- **Path Validation**: All file paths are validated and sandboxed
- **Input Sanitization**: All inputs are validated and sanitized
- **Session Isolation**: Complete separation between different sessions
- **Resource Limits**: Configurable limits on file sizes and execution time

---

## 📊 Tool Usage Patterns

### **When to Use Each Tool**

**bash_execution**:
- System commands and script execution
- Package installation and environment setup
- Build processes and testing
- System information gathering
- Long-running background processes

**file_editor**:
- Code creation and modification
- Configuration file management
- Documentation writing
- Code refactoring and debugging
- Syntax validation and formatting

**workspace_manager**:
- Project initialization and organization
- File uploads and downloads
- Workspace structure management
- Binary file handling
- Cross-session file sharing

**environment_controller**:
- Development environment setup
- Dependency management
- Version control and isolation
- Multi-language project setup
- Environment switching and management

### **Tool Interaction Patterns**
1. **Environment First**: Create and activate environments before other operations
2. **Workspace Organization**: Use workspace manager for project structure
3. **File Operations**: Use file_editor for code and text files
4. **Execution**: Use bash_execution for running code and commands
5. **Iteration**: Repeat the cycle for iterative development

---

## 🔧 Advanced Configuration

### **Performance Tuning**
```javascript
// Adjust session timeout
{
  "SESSION_TIMEOUT": "7200000",  // 2 hours
  "MAX_SESSIONS": "100",         // More concurrent sessions
  "CLEANUP_INTERVAL": "600000"   // 10 minute cleanup
}
```

### **Security Configuration**
```javascript
// Workspace restrictions
{
  "WORKSPACE_ISOLATION": "strict",
  "MAX_FILE_SIZE": "50MB",
  "ALLOWED_EXTENSIONS": [".py", ".js", ".json", ".md"],
  "BLOCKED_COMMANDS": ["rm -rf", "sudo", "chmod 777"]
}
```

### **Monitoring Integration**
```javascript
// Enable detailed logging
{
  "LOG_LEVEL": "debug",
  "METRICS_ENABLED": true,
  "PERFORMANCE_MONITORING": true,
  "AUDIT_LOGGING": true
}
```

---

## 🚨 Common Troubleshooting

### **Tool Call Failures**
- **Session Not Found**: Create session first or use default session
- **File Not Found**: Check file paths and workspace context
- **Permission Denied**: Verify workspace permissions and path access
- **Timeout Errors**: Increase timeout for long-running operations

### **Performance Issues**
- **Slow Response**: Check system resources and session count
- **Memory Usage**: Monitor large file operations and session cleanup
- **Disk Space**: Verify workspace storage availability

### **Integration Issues**
- **MCP Connection**: Verify server startup and stdio communication
- **Tool Discovery**: Ensure all 4 tools are listed in tool discovery
- **Response Parsing**: Check JSON response format and error handling

---

**🎉 Ready to integrate? This MCP server provides everything you need for unlimited local code execution with superior capabilities!**