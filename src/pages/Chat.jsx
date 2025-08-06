import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import Cookies from 'js-cookie';
import { useNavigate } from 'react-router-dom';
import { googleLogout } from '@react-oauth/google';
import './Chat.css';

const Chat = () => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [files, setFiles] = useState([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const token = Cookies.get('jwtToken');
    if (!token) {
      navigate('/');
    }
  }, [navigate]);

  const handleLogout = () => {
    googleLogout();
    Cookies.remove('jwtToken');
    navigate('/');
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    
    const droppedFiles = Array.from(e.dataTransfer.files);
    setFiles(prev => [...prev, ...droppedFiles]);
  };

  const removeFile = (index) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const getFilePreview = (file) => {
    if (file.type.startsWith('image/')) {
      return URL.createObjectURL(file);
    }
    return null;
  };

  const getFileIcon = (file) => {
    const mimeType = file.mime_type || file.type;
    const filename = file.title || file.name || '';
    
    if (mimeType) {
      if (mimeType.startsWith('image/')) return '🖼️';
      if (mimeType.includes('pdf')) return '📄';
      if (mimeType.includes('spreadsheet') || mimeType.includes('xlsx')) return '📊';
      if (mimeType.includes('document') || mimeType.includes('docx')) return '📝';
      if (mimeType.includes('text')) return '📄';
    }
    
    // Fallback to filename extension
    if (filename.includes('.xlsx')) return '📊';
    if (filename.includes('.docx')) return '📝';
    if (filename.includes('.pdf')) return '📄';
    if (filename.includes('.txt')) return '📄';
    if (filename.match(/\.(jpg|jpeg|png|gif)$/i)) return '🖼️';
    
    return '📎';
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Convert base64 to blob for download
  const base64ToBlob = (base64, mimeType) => {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: mimeType });
  };

  // Handle file download
  const downloadFile = (fileBlob, filename, mimeType) => {
    let blob;
    
    if (typeof fileBlob === 'string') {
      blob = base64ToBlob(fileBlob, mimeType);
    } else if (fileBlob instanceof Blob) {
      blob = fileBlob;
    } else {
      blob = new Blob([fileBlob], { type: mimeType });
    }
    
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Get MIME type from filename
  const getMimeTypeFromFilename = (filename) => {
    const extension = filename.split('.').pop().toLowerCase();
    const mimeTypes = {
      'pdf': 'application/pdf',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'txt': 'text/plain',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'csv': 'text/csv'
    };
    return mimeTypes[extension] || 'application/octet-stream';
  };

  // Create preview for response files
  const createFilePreview = (fileBlob, mimeType) => {
    if (typeof fileBlob === 'string' && mimeType && mimeType.startsWith('image/')) {
      return `data:${mimeType};base64,${fileBlob}`;
    }
    
    return null;
  };

  const handleSend = async () => {
    if (!input.trim() && files.length === 0) return;

    const userMsg = { 
      sender: 'user', 
      text: input,
      files: files.map(file => ({
        name: file.name,
        size: file.size,
        type: file.type
      }))
    };
    
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);
    
    const currentInput = input;
    const currentFiles = files;
    setInput('');
    setFiles([]);

    try {
      const token = Cookies.get('jwtToken');
      
      let requestData;
      let headers = {
        'Authorization': `Bearer ${token}`
      };

      if (currentFiles.length > 0) {
        const formData = new FormData();
        formData.append('query', currentInput);
        
        currentFiles.forEach((file, index) => {
          formData.append("files[]", file);
        });
        
        requestData = formData;
        headers['Content-Type'] = 'multipart/form-data';
      } else {
        requestData = { query: currentInput };
        headers['Content-Type'] = 'application/json';
      }

      const res = await axios.post(
        'http://localhost:9998/query',
        requestData,
        { headers }
      );
      
      const summary = res.data.result["summary"];
      const responseFiles = res.data.result["files"];
      
      const cleanText = summary.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      const botMsg = { 
        sender: 'bot', 
        text: cleanText,
        responseFiles: responseFiles || []
      };
      setMessages(prev => [...prev, botMsg]);
    } catch (error) {
      console.error('Error:', error);
      setMessages(prev => [...prev, { sender: 'bot', text: 'Something went wrong.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div 
      className={`chat-container ${isDragOver ? 'drag-over' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="chat-header">
        <button className="logout-button" onClick={handleLogout}>Logout</button>
      </div>

      <div className="chat-body">
        {messages.length === 0 ? (
          <div className="welcome-screen">
            <h1 className="welcome-title">Where should we begin?</h1>
          </div>
        ) : (
          <div className="chat-messages">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`chat-bubble ${msg.sender === 'user' ? 'user' : 'bot'}`}
              >
                <div className="message-text">{msg.text}</div>
                
                {/* User uploaded files */}
                {msg.files && msg.files.length > 0 && (
                  <div className="message-files">
                    <div className="files-header">Uploaded files:</div>
                    {msg.files.map((file, fileIndex) => (
                      <div key={fileIndex} className="message-file">
                        <span className="file-icon">{getFileIcon(file)}</span>
                        <span className="file-name">{file.name}</span>
                        <span className="file-size">({formatFileSize(file.size)})</span>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Bot response files */}
                {msg.responseFiles && msg.responseFiles.length > 0 && (
                  <div className="response-files">
                    <div className="files-header">Generated files:</div>
                    {msg.responseFiles.map((file, fileIndex) => (
                      <div key={file.id || fileIndex} className="response-file">
                        <div className="file-info">
                          <span className="file-icon">{getFileIcon(file)}</span>
                          <span className="file-name">{file.title}</span>
                          <span className="file-type">({file.mime_type})</span>
                          <button 
                            className="download-btn"
                            onClick={() => downloadFile(file.blob, file.title, file.mime_type)}
                            title="Download file"
                          >
                            ⬇️ Download
                          </button>
                        </div>
                        
                        {/* Show image preview if it's an image */}
                        {createFilePreview(file.blob, file.mime_type) && (
                          <div className="file-preview">
                            <img 
                              src={createFilePreview(file.blob, file.mime_type)}
                              alt={file.title}
                              className="response-file-preview"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            
            {isLoading && (
              <div className="chat-bubble bot loading">
                <div className="message-text">Thinking...</div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      <div className="chat-footer">
        {files.length > 0 && (
          <div className="file-preview-container">
            <div className="file-preview-header">
              <span>Files to send ({files.length})</span>
            </div>
            <div className="file-preview-list">
              {files.map((file, index) => (
                <div key={index} className="file-preview-item">
                  {getFilePreview(file) ? (
                    <img 
                      src={getFilePreview(file)} 
                      alt={file.name}
                      className="file-preview-image"
                    />
                  ) : (
                    <div className="file-preview-placeholder">
                      <span className="file-icon-large">{getFileIcon(file)}</span>
                    </div>
                  )}
                  <div className="file-info">
                    <div className="file-name" title={file.name}>
                      {file.name.length > 20 ? file.name.substr(0, 20) + '...' : file.name}
                    </div>
                    <div className="file-size">{formatFileSize(file.size)}</div>
                  </div>
                  <button 
                    className="remove-file-btn"
                    onClick={() => removeFile(index)}
                    title="Remove file"
                  >
                    x
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        
        <div className="input-container">
          <input
            type="text"
            placeholder="Ask anything"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
          />
          <button 
            className="send-button" 
            onClick={handleSend}
            disabled={(!input.trim() && files.length === 0) || isLoading}
          >
            {isLoading ? '...' : '↑'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default Chat;