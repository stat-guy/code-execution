# MCP Code Execution Server - Agent Implementation Guide

> **FOR AI AGENTS/LLMs ONLY** - This document contains instructions for AI assistants to implement the Advanced MCP Code Execution Server.

## Quick Implementation Protocol

### Step 1: Download and Install
```bash
# Clone repository
git clone https://github.com/stat-guy/code-execution.git
cd code-execution

# Install dependencies
npm install

# Verify installation
npm test
```

### Step 2: Add to MCP Configuration
Add to your MCP server configuration (typically `~/.config/claude_desktop_config.json` or similar):
```json
{
  "mcpServers": {
    "code-execution": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/code-execution/index.js"]
    }
  }
}
```

**CRITICAL**: Replace `/ABSOLUTE/PATH/TO` with the actual absolute path to the cloned repository.

### Step 3: Available Tools
The server provides these MCP tools:

#### Core Execution
- `bash_execution(command, session_id="default", timeout=30000, background=false, shell="/bin/bash")`

#### Advanced File Operations
- `file_editor(operation, path, session_id="default", ...)`
  - Operations: `view`, `create`, `str_replace`, `edit_lines`, `append`, `backup`
  - Includes syntax validation, automatic backups, and diff generation

#### Workspace Management
- `workspace_manager(operation, session_id="default", ...)`
  - Operations: `upload_file`, `download_file`, `list_workspace`, `create_project`, `switch_project`, `archive_project`
  - Supports project templates: `empty`, `python`, `nodejs`, `go`

#### Development Environment Control
- `environment_controller(operation, session_id="default", ...)`
  - Operations: `create_env`, `list_envs`, `activate_env`, `install_packages`, `export_env`, `clone_env`
  - Multi-language support: Python, Node.js, Go

## Usage Patterns for Agents

### Basic Command Execution
```python
# Simple command
result = await bash_execution("ls -la")

# Command with session persistence
result = await bash_execution("export API_KEY=test123", session_id="web-project")
result = await bash_execution("echo $API_KEY", session_id="web-project")  # Will output: test123

# Background execution for long-running processes
result = await bash_execution("npm run dev", background=True, session_id="web-project")
```

### Advanced File Operations
```python
# Create file with syntax validation
result = await file_editor(
    operation="create",
    path="app.py",
    file_text="import pandas as pd\nprint('Hello, World!')",
    session_id="data-project"
)

# Smart string replacement with diff generation
result = await file_editor(
    operation="str_replace",
    path="app.py",
    old_str="print('Hello, World!')",
    new_str="print('Hello, Code Execution!')",
    session_id="data-project"
)

# View file with syntax highlighting
result = await file_editor(
    operation="view",
    path="app.py",
    session_id="data-project"
)
```

### Workspace Management
```python
# Create project workspace from template
result = await workspace_manager(
    operation="create_project",
    project_name="ml_analysis",
    template="python",
    session_id="ml-session"
)

# Upload data file
result = await workspace_manager(
    operation="upload_file",
    file_path="data/dataset.csv",
    content="name,age,city\nJohn,30,NYC\nJane,25,LA",
    encoding="utf-8",
    session_id="ml-session"
)

# List workspace contents recursively
result = await workspace_manager(
    operation="list_workspace",
    path="/",
    recursive=True,
    session_id="ml-session"
)
```

### Development Environment Management
```python
# Create Python environment with packages
result = await environment_controller(
    operation="create_env",
    env_name="data_science",
    env_type="python",
    packages=["pandas", "numpy", "matplotlib", "scikit-learn"],
    session_id="ml-session"
)

# Activate environment
result = await environment_controller(
    operation="activate_env",
    env_name="data_science",
    session_id="ml-session"
)

# Create Node.js environment
result = await environment_controller(
    operation="create_env",
    env_name="webapp",
    env_type="nodejs",
    packages=["express", "react", "typescript"],
    session_id="web-session"
)
```

## Advanced Implementation Strategies

### Multi-Session Workflows
Use separate sessions for:
- Different projects (data science, web development, ML experiments)
- Different development stages (development, testing, production)
- Different programming languages or frameworks
- Isolated workspaces requiring different dependencies

### Complete Development Pipeline
```python
async def setup_data_science_project(project_name: str):
    session_id = f"ds_{project_name}"

    # Create project workspace
    await workspace_manager(
        operation="create_project",
        project_name=project_name,
        template="python",
        session_id=session_id
    )

    # Create specialized environment
    await environment_controller(
        operation="create_env",
        env_name=f"{project_name}_env",
        env_type="python",
        packages=["pandas", "numpy", "matplotlib", "jupyter", "scikit-learn"],
        session_id=session_id
    )

    # Activate environment
    await environment_controller(
        operation="activate_env",
        env_name=f"{project_name}_env",
        session_id=session_id
    )

    # Create analysis template
    await file_editor(
        operation="create",
        path="analysis.py",
        file_text="""import pandas as pd
import numpy as np
import matplotlib.pyplot as plt

# Load data
# df = pd.read_csv('data.csv')

# Analysis code here
print('Data analysis environment ready!')
""",
        session_id=session_id
    )

    return session_id
```

### Web Development Workflow
```python
async def setup_web_project(project_name: str):
    session_id = f"web_{project_name}"

    # Create Node.js project
    await workspace_manager(
        operation="create_project",
        project_name=project_name,
        template="nodejs",
        session_id=session_id
    )

    # Setup web environment
    await environment_controller(
        operation="create_env",
        env_name=f"{project_name}_env",
        env_type="nodejs",
        packages=["express", "cors", "helmet", "morgan"],
        session_id=session_id
    )

    # Create server file
    await file_editor(
        operation="create",
        path=f"projects/{project_name}/server.js",
        file_text="""const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(morgan('combined'));
app.use(express.json());

// Routes
app.get('/', (req, res) => {
    res.json({ message: 'Hello from local server!', timestamp: new Date() });
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
""",
        session_id=session_id
    )

    # Install dependencies and start development server
    await bash_execution(
        f"cd projects/{project_name} && npm install",
        session_id=session_id,
        timeout=120000
    )

    return session_id
```

### Error Handling Protocol
```python
async def robust_file_operation(operation_params: dict, session_id: str, max_retries: int = 3):
    for attempt in range(max_retries):
        try:
            result = await file_editor(**operation_params, session_id=session_id)

            if result.get("error"):
                # Handle file-specific errors
                if "syntax" in result["error"].lower():
                    # Fix syntax and retry
                    continue
                elif "permission" in result["error"].lower():
                    # Handle permission issues
                    await bash_execution(f"chmod 644 {operation_params['path']}", session_id=session_id)
                    continue

            return result

        except Exception as e:
            if attempt == max_retries - 1:
                raise e
            # Wait and retry
            await asyncio.sleep(1)

    raise Exception(f"Failed after {max_retries} attempts")
```

## Integration Examples

### Data Science Agent
```python
async def run_data_analysis(dataset_path: str, session_id: str):
    # Upload dataset
    with open(dataset_path, 'r') as f:
        data_content = f.read()

    await workspace_manager(
        operation="upload_file",
        file_path="data.csv",
        content=data_content,
        session_id=session_id
    )

    # Create analysis script
    analysis_script = """
import pandas as pd
import matplotlib.pyplot as plt

# Load and analyze data
df = pd.read_csv('data.csv')
print("Dataset shape:", df.shape)
print("\\nDataset info:")
print(df.describe())

# Create visualization
if len(df.columns) >= 2:
    df.plot(kind='scatter', x=df.columns[0], y=df.columns[1])
    plt.savefig('analysis_plot.png')
    print("\\nVisualization saved as analysis_plot.png")
"""

    await file_editor(
        operation="create",
        path="analyze.py",
        file_text=analysis_script,
        session_id=session_id
    )

    # Run analysis
    result = await bash_execution(
        "python analyze.py",
        session_id=session_id,
        timeout=60000
    )

    return result
```

### Multi-Language Development Agent
```python
async def setup_fullstack_project(project_name: str):
    # Backend (Python FastAPI)
    backend_session = f"backend_{project_name}"
    await environment_controller(
        operation="create_env",
        env_name="fastapi_backend",
        env_type="python",
        packages=["fastapi", "uvicorn", "sqlalchemy", "pydantic"],
        session_id=backend_session
    )

    # Frontend (React)
    frontend_session = f"frontend_{project_name}"
    await environment_controller(
        operation="create_env",
        env_name="react_frontend",
        env_type="nodejs",
        packages=["react", "typescript", "axios", "tailwindcss"],
        session_id=frontend_session
    )

    # Database setup
    await file_editor(
        operation="create",
        path="backend/main.py",
        file_text="""from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
async def root():
    return {"message": "FastAPI Backend Running"}

@app.get("/api/health")
async def health_check():
    return {"status": "healthy", "service": "backend"}
""",
        session_id=backend_session
    )

    return {"backend_session": backend_session, "frontend_session": frontend_session}
```

## Performance Optimization

### Session Strategy
- **Create dedicated sessions** for different programming languages
- **Use project templates** to speed up initialization
- **Activate environments early** in the workflow
- **Batch file operations** when possible

### File Operation Optimization
- **Use `str_replace`** for targeted edits instead of recreating files
- **Leverage automatic backups** for safe iterative development
- **Use syntax validation** to catch errors early
- **Stream large files** through upload/download operations

### Environment Management
- **Reuse environments** for similar projects
- **Export/clone environments** for consistent setups
- **Package management** - install packages in batches
- **Environment activation** - activate once per session

## Troubleshooting for Agents

### Common Issues and Solutions

**Tool not available**:
- Verify MCP server is properly configured
- Check absolute paths in configuration
- Restart the host application (Claude Desktop, etc.)
- Ensure Node.js 16+ is installed

**Syntax validation failures**:
- Check file extension matches content type
- Validate JSON/YAML syntax before file creation
- Use appropriate encoding for file content
- Review syntax error messages in response

**Environment creation failures**:
- Verify language runtimes are installed (Python, Node.js, Go)
- Check package names and versions
- Ensure sufficient disk space for environments
- Monitor package installation timeout settings

**Workspace permission errors**:
- Ensure workspace directory is writable
- Check path traversal protections
- Use relative paths within workspace
- Verify session isolation is working properly

### Best Practices Summary
1. **Always use absolute paths** in MCP configuration
2. **Create isolated sessions** for different projects/languages
3. **Use appropriate templates** for project initialization
4. **Activate environments** before running code
5. **Handle syntax validation** in file operations
6. **Leverage automatic backups** for safe development
7. **Use background execution** for long-running processes
8. **Clean up sessions** when workflows complete

### Integration with Bash Server
For optimal performance, use both servers together:
- **Bash Server**: System commands, process management, background jobs
- **Code Execution Server**: File operations, workspace management, development environments

```python
# Recommended dual-server setup
# Use bash server for system operations
await bash.execute_command("git clone https://github.com/user/project.git")

# Use code-execution server for development setup
await code_execution.workspace_manager(operation="create_project", template="python")
await code_execution.environment_controller(operation="create_env", packages=["fastapi"])
await code_execution.file_editor(operation="create", path="main.py", content="...")

# Use bash server for testing and deployment
await bash.execute_command("pytest tests/", background=True)
```

---

**This server provides the most comprehensive code execution environment for AI assistants, featuring advanced workspace management, multi-language support, and professional development tools. Use it to build complete development workflows with session isolation and environment management.**