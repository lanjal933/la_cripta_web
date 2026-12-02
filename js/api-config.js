// API Configuration
// Change this URL to your production backend URL when deploying
const API_CONFIG = {
  BASE_URL: window.location.hostname === 'localhost' 
    ? 'http://localhost:3000/api'
    : 'https://your-backend-url.onrender.com/api',
  
  SOCKET_URL: window.location.hostname === 'localhost'
    ? 'http://localhost:3000'
    : 'https://your-backend-url.onrender.com'
};

// Set global API URL for api-client.js
window.API_BASE_URL = API_CONFIG.BASE_URL;
