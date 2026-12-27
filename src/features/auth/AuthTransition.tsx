import React from 'react';
import { useLocation } from 'react-router-dom';
import { Box, keyframes } from '@mui/material';

const slideFrom = (x: string) => keyframes`
  from { opacity: 0; transform: translateX(${x}); }
  to { opacity: 1; transform: none; }
`;
const fromLeft = slideFrom('-32px');
const fromRight = slideFrom('32px');

const AuthTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();

  return (
    <Box
      key={pathname}
      sx={{
        minHeight: '100vh',
        animation: `${pathname === '/auth/login' ? fromLeft : fromRight} 0.35s ease`,
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
      }}
    >
      {children}
    </Box>
  );
};

export default AuthTransition;
