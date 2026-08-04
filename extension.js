const vscode = require('vscode');
const axios = require('axios');

// Store uploaded documents in memory
let uploadedDocuments = [];

function activate(context) {
    console.log('QueryKitty extension is now active!');
    
    try {
        // Register a command to show the chat panel
        const command = vscode.commands.registerCommand('querykitty.showChat', () => {
            console.log('Show chat command triggered');
            
            // Create a new webview panel
            const panel = vscode.window.createWebviewPanel(
                'querykitty.chat',
                'QueryKitty Chat',
                vscode.ViewColumn.One,
                {
                    enableScripts: true,
                    retainContextWhenHidden: true
                }
            );
            
            // Set the HTML content
            panel.webview.html = getWebviewContent();
            
            // Handle messages from the webview
            panel.webview.onDidReceiveMessage(
                message => {
                    console.log('Received message:', message.command);
                    handleWebviewMessage(message, panel);
                },
                undefined,
                context.subscriptions
            );
        });
        
        context.subscriptions.push(command);
        
        console.log('Command registered successfully');
    } catch (error) {
        console.error('Error registering extension:', error);
    }
}

function handleWebviewMessage(message, panel) {
    switch (message.command) {
        case 'askQuestion':
            handleAskQuestion(message, panel);
            break;
        case 'saveApiKey':
            handleSaveApiKey(message, panel);
            break;
        case 'getApiKeys':
            handleGetApiKeys(panel);
            break;
        case 'uploadDocument':
            handleUploadDocument(panel);
            break;
        case 'getDocuments':
            handleGetDocuments(panel);
            break;
        case 'deleteDocument':
            handleDeleteDocument(message, panel);
            break;
    }
}

async function handleAskQuestion(message, panel) {
    try {
        // Check if API keys are configured
        const llmApiKey = getApiKey(message.llmProvider);
        const embeddingApiKey = getApiKey(message.embeddingProvider);
        
        if (!llmApiKey) {
            vscode.window.showErrorMessage(`API key for ${message.llmProvider} is not configured.`);
            return;
        }
        
        if (!embeddingApiKey) {
            vscode.window.showErrorMessage(`API key for ${message.embeddingProvider} is not configured.`);
            return;
        }

        panel.webview.postMessage({ command: 'addMessage', text: 'Thinking...' });

        // Get the appropriate model names based on the provider
        const llmModel = getLlmModel(message.llmProvider);
        const embeddingModel = getEmbeddingModel(message.embeddingProvider);

        const response = await axios.post('http://localhost:3000/ask-question', {
            question: message.text,
            llmProvider: message.llmProvider,
            llmModel: llmModel,
            embeddingProvider: message.embeddingProvider,
            embeddingModel: embeddingModel
        });

        const answer = response.data.answer;
        panel.webview.postMessage({ command: 'addMessage', text: answer });

    } catch (error) {
        if (error.code === 'ECONNREFUSED') {
            vscode.window.showErrorMessage('Could not connect to QueryKitty backend. Please make sure the server is running at http://localhost:3000');
        } else {
            vscode.window.showErrorMessage(`Failed to get a response: ${error.message}`);
        }
        panel.webview.postMessage({ command: 'addMessage', text: `Error: ${error.message}` });
    }
}

async function handleSaveApiKey(message, panel) {
    try {
        const config = vscode.workspace.getConfiguration('querykitty');
        const keyName = `${message.provider}ApiKey`;
        await config.update(keyName, message.apiKey, vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(`${message.provider} API key saved successfully.`);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to save API key: ${error.message}`);
    }
}

function handleGetApiKeys(panel) {
    try {
        const config = vscode.workspace.getConfiguration('querykitty');
        const apiKeys = {
            gemini: config.get('geminiApiKey'),
            groq: config.get('groqApiKey'),
            openai: config.get('openaiApiKey'),
            nomic: config.get('nomicApiKey')
        };
        
        panel.webview.postMessage({
            command: 'updateApiKeys',
            apiKeys: apiKeys
        });
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to get API keys: ${error.message}`);
    }
}

async function handleUploadDocument(panel) {
    try {
        const options = {
            canSelectMany: false,
            openLabel: 'Select a document',
            filters: {
                'Documents': ['pdf', 'docx', 'txt']
            }
        };

        const fileUri = await vscode.window.showOpenDialog(options);
        if (fileUri && fileUri[0]) {
            vscode.window.showInformationMessage('Uploading document...', 'Please wait...');
            
            const fs = require('fs');
            const FormData = require('form-data');
            const path = require('path');

            // Correctly get the file system path
            const filePath = fileUri[0].fsPath;
            const fileBuffer = fs.readFileSync(filePath);
            const fileName = path.basename(filePath);

            const config = vscode.workspace.getConfiguration('querykitty');
            const embeddingProvider = config.get('selectedEmbeddingProvider') || 'gemini';
            const embeddingModel = getEmbeddingModel(embeddingProvider);
            
            // Check if embedding API key is configured
            const embeddingApiKey = getApiKey(embeddingProvider);
            if (!embeddingApiKey) {
                vscode.window.showErrorMessage(`API key for ${embeddingProvider} is not configured.`);
                return;
            }

            const form = new FormData();
            form.append('document', fileBuffer, fileName);
            form.append('embeddingProvider', embeddingProvider);
            form.append('embeddingModel', embeddingModel);

            const response = await axios.post('http://localhost:3000/upload-document', form, {
                headers: form.getHeaders()
            });

            vscode.window.showInformationMessage(response.data.message);
            
            // Add the document to our in-memory list
            uploadedDocuments.push({ name: fileName });
            
            // Send the updated document list to the webview
            panel.webview.postMessage({ 
                command: 'updateDocuments', 
                documents: uploadedDocuments 
            });

            panel.webview.postMessage({ command: 'documentUploaded', fileName });
        }
    } catch (error) {
        vscode.window.showErrorMessage(`Error uploading document: ${error.message}`);
    }
}

async function handleGetDocuments(panel) {
    try {
        // Fetch documents from the server instead of using in-memory list
        const response = await axios.get('http://localhost:3000/list-documents');
        const documents = response.data.documents;
        
        // Update our in-memory list to match the server
        uploadedDocuments = documents;
        
        // Send the document list to the webview
        panel.webview.postMessage({
            command: 'updateDocuments',
            documents: documents
        });
    } catch (error) {
        if (error.code === 'ECONNREFUSED') {
            vscode.window.showErrorMessage('Could not connect to QueryKitty backend. Please make sure the server is running at http://localhost:3000');
        } else {
            vscode.window.showErrorMessage(`Failed to get documents: ${error.message}`);
        }
        
        // Fall back to in-memory list if server is unavailable
        panel.webview.postMessage({
            command: 'updateDocuments',
            documents: uploadedDocuments
        });
    }
}

async function handleDeleteDocument(message, panel) {
    try {
        // Make an API call to delete the document from the database
        const response = await axios.delete(`http://localhost:3000/delete-document/${encodeURIComponent(message.fileName)}`);
        
        // Show success message
        vscode.window.showInformationMessage(response.data.message);
        
        // Remove the document from our in-memory list
        uploadedDocuments = uploadedDocuments.filter(doc => doc.name !== message.fileName);
        
        // Refresh the document list in the UI
        handleGetDocuments(panel);
    } catch (error) {
        if (error.response) {
            vscode.window.showErrorMessage(`Server error: ${error.response.data.error || 'Unknown error'}`);
        } else if (error.request) {
            vscode.window.showErrorMessage('No response from server. Please check your connection.');
        } else {
            vscode.window.showErrorMessage(`Request failed: ${error.message}`);
        }
    }
}

function getApiKey(provider) {
    const config = vscode.workspace.getConfiguration('querykitty');
    const keyName = `${provider}ApiKey`;
    return config.get(keyName);
}

function getLlmModel(provider) {
    const config = vscode.workspace.getConfiguration('querykitty');
    const model = config.get('selectedLlmModel');
    
    // If a specific model is configured, use it
    if (model) {
        return model;
    }
    
    // Otherwise, use a default based on the provider
    switch (provider) {
        case 'gemini':
            return 'gemini-2.5-flash';
        case 'groq':
            return 'llama-3.1-8b-instant';
        case 'openai':
            return 'gpt-4o';
        default:
            return 'gemini-2.5-flash';
    }
}

function getEmbeddingModel(provider) {
    const config = vscode.workspace.getConfiguration('querykitty');
    const model = config.get('selectedEmbeddingModel');
    
    // If a specific model is configured, use it
    if (model) {
        return model;
    }
    
    // Otherwise, use a default based on the provider
    switch (provider) {
        case 'gemini':
            return 'gemini-embedding-001';
        case 'nomic':
            return 'nomic-embed-text-v1';
        case 'openai':
            return 'text-embedding-3-small';
        default:
            return 'gemini-embedding-001';
    }
}

function getWebviewContent() {
    return `<!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>QueryKitty</title>
        <style>
            body {
                font-family: var(--vscode-font-family);
                color: var(--vscode-foreground);
                background-color: var(--vscode-editor-background);
                padding: 10px;
            }
            .container {
                display: flex;
                flex-direction: column;
                height: 100vh;
            }
            .header {
                margin-bottom: 10px;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            .document-count {
                background-color: var(--vscode-badge-background);
                color: var(--vscode-badge-foreground);
                border-radius: 10px;
                padding: 2px 8px;
                font-size: 12px;
                margin-left: 10px;
            }
            .model-selection {
                display: flex;
                margin-bottom: 10px;
                gap: 10px;
            }
            .model-group {
                display: flex;
                flex-direction: column;
                flex: 1;
            }
            .model-group label {
                font-size: 12px;
                margin-bottom: 4px;
            }
            .model-group select {
                padding: 4px;
                background-color: var(--vscode-dropdown-background);
                color: var(--vscode-dropdown-foreground);
                border: 1px solid var(--vscode-dropdown-border);
            }
            .content {
                flex: 1;
                border: 1px solid var(--vscode-panel-border);
                padding: 10px;
                overflow-y: auto;
                margin-bottom: 10px;
            }
            .input-container {
                display: flex;
                margin-top: 10px;
            }
            input {
                flex: 1;
                padding: 5px;
                background-color: var(--vscode-input-background);
                color: var(--vscode-input-foreground);
                border: 1px solid var(--vscode-input-border);
            }
            button {
                padding: 5px 10px;
                background-color: var(--vscode-button-background);
                color: var(--vscode-button-foreground);
                border: none;
                margin-left: 5px;
            }
            button:hover {
                background-color: var(--vscode-button-hoverBackground);
            }
            .tabs {
                display: flex;
                border-bottom: 1px solid var(--vscode-panel-border);
                margin-bottom: 10px;
            }
            .tab-button {
                background-color: var(--vscode-tab-inactiveBackground);
                border: none;
                padding: 8px 16px;
                cursor: pointer;
                color: var(--vscode-tab-inactiveForeground);
            }
            .tab-button.active {
                background-color: var(--vscode-tab-activeBackground);
                color: var(--vscode-tab-activeForeground);
                border-bottom: 2px solid var(--vscode-tab-activeBorder);
            }
            .tab-content {
                display: none;
            }
            .tab-content.active {
                display: flex;
                flex-direction: column;
                flex: 1;
            }
            .api-key-container {
                display: flex;
                flex-direction: column;
                gap: 10px;
            }
            .api-key-input {
                display: flex;
                align-items: center;
                gap: 5px;
            }
            .api-key-input label {
                width: 60px;
                font-size: 12px;
            }
            .api-key-input input {
                flex: 1;
                padding: 4px;
                background-color: var(--vscode-input-background);
                color: var(--vscode-input-foreground);
                border: 1px solid var(--vscode-input-border);
            }
            .api-key-input button {
                padding: 4px 8px;
                background-color: var(--vscode-button-background);
                color: var(--vscode-button-foreground);
                border: none;
                border-radius: 2px;
                cursor: pointer;
            }
            .api-key-input button:hover {
                background-color: var(--vscode-button-hoverBackground);
            }
            .document-actions {
                margin-bottom: 10px;
            }
            .document-list {
                max-height: 200px;
                overflow-y: auto;
                border: 1px solid var(--vscode-panel-border);
                border-radius: 4px;
                padding: 5px;
            }
            .document-item {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 3px 0;
            }
            .document-item button {
                background: none;
                border: none;
                color: var(--vscode-errorForeground);
                cursor: pointer;
                font-size: 16px;
                padding: 0 5px;
            }
            h3 {
                margin-top: 0;
                color: var(--vscode-foreground);
            }
            .notification {
                padding: 8px;
                margin: 5px 0;
                border-radius: 4px;
                background-color: var(--vscode-notifications-background);
                color: var(--vscode-notifications-foreground);
                border-left: 4px solid var(--vscode-notifications-border);
            }
            .notification.success {
                border-left-color: var(--vscode-testing-iconPassed);
            }
            .notification.error {
                border-left-color: var(--vscode-testing-iconFailed);
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h2>QueryKitty</h2>
                <div class="document-count" id="document-count">0 Documents</div>
            </div>
            
            <div class="tabs">
                <button class="tab-button active" data-tab="chat">Chat</button>
                <button class="tab-button" data-tab="api-keys">API Keys</button>
                <button class="tab-button" data-tab="documents">Documents</button>
            </div>
            
            <div id="chat" class="tab-content active">
                <div class="model-selection">
                    <div class="model-group">
                        <label for="llm-model">LLM Model:</label>
                        <select id="llm-model">
                            <option value="gemini">Gemini (Free)</option>
                            <option value="groq">Groq (Free)</option>
                            <option value="openai">OpenAI (Paid)</option>
                        </select>
                    </div>
                    <div class="model-group">
                        <label for="embedding-model">Embedding Model:</label>
                        <select id="embedding-model">
                            <option value="gemini">Gemini (Free)</option>
                            <option value="nomic">Nomic (Free)</option>
                            <option value="openai">OpenAI (Paid)</option>
                        </select>
                    </div>
                </div>
                
                <div class="content" id="content">
                    <p>Welcome to QueryKitty! This is chat interface.</p>
                </div>
                
                <div class="input-container">
                    <input type="text" id="question-input" placeholder="Ask a question..." />
                    <button id="send-btn">Send</button>
                </div>
            </div>
            
            <div id="api-keys" class="tab-content">
                <h3>API Keys Configuration</h3>
                <div class="api-key-container">
                    <div class="api-key-input">
                        <label for="gemini-api-key">Gemini:</label>
                        <input type="password" id="gemini-api-key" placeholder="Enter Gemini API key">
                        <button id="save-gemini-key">Save</button>
                    </div>
                    <div class="api-key-input">
                        <label for="groq-api-key">Groq:</label>
                        <input type="password" id="groq-api-key" placeholder="Enter Groq API key">
                        <button id="save-groq-key">Save</button>
                    </div>
                    <div class="api-key-input">
                        <label for="openai-api-key">OpenAI:</label>
                        <input type="password" id="openai-api-key" placeholder="Enter OpenAI API key">
                        <button id="save-openai-key">Save</button>
                    </div>
                    <div class="api-key-input">
                        <label for="nomic-api-key">Nomic:</label>
                        <input type="password" id="nomic-api-key" placeholder="Enter Nomic API key">
                        <button id="save-nomic-key">Save</button>
                    </div>
                </div>
            </div>
            
            <div id="documents" class="tab-content">
                <h3>Uploaded Documents</h3>
                <div class="document-actions">
                    <button id="upload-document-btn">Upload Document</button>
                </div>
                <div id="document-list" class="document-list">
                    <p>No documents uploaded yet.</p>
                </div>
                <div id="document-notification"></div>
            </div>
        </div>
        <script>
            const vscode = acquireVsCodeApi();
            
            // Tab functionality
            const tabButtons = document.querySelectorAll('.tab-button');
            const tabContents = document.querySelectorAll('.tab-content');
            
            tabButtons.forEach(button => {
                button.addEventListener('click', () => {
                    const tabId = button.getAttribute('data-tab');
                    
                    // Remove active class from all buttons and contents
                    tabButtons.forEach(btn => btn.classList.remove('active'));
                    tabContents.forEach(content => content.classList.remove('active'));
                    
                    // Add active class to clicked button and corresponding content
                    button.classList.add('active');
                    document.getElementById(tabId).classList.add('active');
                });
            });
            
            // Chat functionality
            const content = document.getElementById('content');
            const input = document.getElementById('question-input');
            const sendBtn = document.getElementById('send-btn');
            const llmModelSelect = document.getElementById('llm-model');
            const embeddingModelSelect = document.getElementById('embedding-model');
            
            sendBtn.addEventListener('click', () => {
                const question = input.value;
                if (question) {
                    content.innerHTML += '<p><strong>You:</strong> ' + question + '</p>';
                    input.value = '';
                    
                    vscode.postMessage({
                        command: 'askQuestion',
                        text: question,
                        llmProvider: llmModelSelect.value,
                        embeddingProvider: embeddingModelSelect.value
                    });
                }
            });
            
            // API key functionality
            const saveGeminiKeyBtn = document.getElementById('save-gemini-key');
            const saveGroqKeyBtn = document.getElementById('save-groq-key');
            const saveOpenaiKeyBtn = document.getElementById('save-openai-key');
            const saveNomicKeyBtn = document.getElementById('save-nomic-key');
            
            saveGeminiKeyBtn.addEventListener('click', () => {
                const apiKey = document.getElementById('gemini-api-key').value;
                if (apiKey) {
                    vscode.postMessage({
                        command: 'saveApiKey',
                        provider: 'gemini',
                        apiKey: apiKey
                    });
                }
            });
            
            saveGroqKeyBtn.addEventListener('click', () => {
                const apiKey = document.getElementById('groq-api-key').value;
                if (apiKey) {
                    vscode.postMessage({
                        command: 'saveApiKey',
                        provider: 'groq',
                        apiKey: apiKey
                    });
                }
            });
            
            saveOpenaiKeyBtn.addEventListener('click', () => {
                const apiKey = document.getElementById('openai-api-key').value;
                if (apiKey) {
                    vscode.postMessage({
                        command: 'saveApiKey',
                        provider: 'openai',
                        apiKey: apiKey
                    });
                }
            });
            
            saveNomicKeyBtn.addEventListener('click', () => {
                const apiKey = document.getElementById('nomic-api-key').value;
                if (apiKey) {
                    vscode.postMessage({
                        command: 'saveApiKey',
                        provider: 'nomic',
                        apiKey: apiKey
                    });
                }
            });
            
            // Document functionality
            const uploadDocumentBtn = document.getElementById('upload-document-btn');
            uploadDocumentBtn.addEventListener('click', () => {
                vscode.postMessage({
                    command: 'uploadDocument'
                });
            });
            
            // Listen for messages from the extension
            window.addEventListener('message', event => {
                const message = event.data;
                
                switch (message.command) {
                    case 'addMessage':
                        content.innerHTML += '<p><strong>Bot:</strong> ' + message.text + '</p>';
                        break;
                    case 'updateApiKeys':
                        if (message.apiKeys.gemini) document.getElementById('gemini-api-key').value = message.apiKeys.gemini;
                        if (message.apiKeys.groq) document.getElementById('groq-api-key').value = message.apiKeys.groq;
                        if (message.apiKeys.openai) document.getElementById('openai-api-key').value = message.apiKeys.openai;
                        if (message.apiKeys.nomic) document.getElementById('nomic-api-key').value = message.apiKeys.nomic;
                        break;
                    case 'updateDocuments':
                        updateDocumentList(message.documents);
                        // Update the document count
                        document.getElementById('document-count').textContent = message.documents.length + ' Documents';
                        break;
                    case 'documentUploaded':
                        showDocumentNotification(message.fileName, 'success');
                        break;
                }
            });
            
            function showDocumentNotification(fileName, type) {
                const notificationContainer = document.getElementById('document-notification');
                const notification = document.createElement('div');
                notification.className = 'notification ' + type;
                
                if (type === 'success') {
                    notification.textContent = 'Document "' + fileName + '" uploaded successfully!';
                } else {
                    notification.textContent = 'Error uploading document: ' + fileName;
                }
                
                notificationContainer.appendChild(notification);
                
                // Remove the notification after 5 seconds
                setTimeout(() => {
                    notification.remove();
                }, 5000);
            }
            
            function updateDocumentList(documents) {
                const documentList = document.getElementById('document-list');
                
                if (documents.length === 0) {
                    documentList.innerHTML = '<p>No documents uploaded yet.</p>';
                    return;
                }
                
                let html = '';
                documents.forEach(doc => {
                    html += '<div class="document-item">';
                    html += '<span>' + doc.name + '</span>';
                    html += '<button class="delete-document" data-filename="' + doc.name + '">Delete</button>';
                    html += '</div>';
                });
                
                documentList.innerHTML = html;
                
                // Add event listeners for delete buttons
                document.querySelectorAll('.delete-document').forEach(button => {
                    button.addEventListener('click', () => {
                        const fileName = button.getAttribute('data-filename');
                        vscode.postMessage({
                            command: 'deleteDocument',
                            fileName: fileName
                        });
                    });
                });
            }
            
            // Request initial data
            vscode.postMessage({ command: 'getApiKeys' });
            vscode.postMessage({ command: 'getDocuments' });
        </script>
    </body>
    </html>`;
}

function deactivate() {
    console.log('QueryKitty extension is now deactivated');
}

module.exports = { activate, deactivate };