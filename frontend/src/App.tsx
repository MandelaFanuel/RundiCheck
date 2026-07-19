import React from 'react';
import { BrowserRouter as Router } from 'react-router-dom';

import AppRoutes from './routes';
import Header from './components/Header';
import RealtimeBridge from './components/RealtimeBridge';
import { ThemeProvider } from './contexts/ThemeContext';

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <Router>
        <Header />
        <RealtimeBridge />
        <AppRoutes />
      </Router>
    </ThemeProvider>
  );
};

export default App;
