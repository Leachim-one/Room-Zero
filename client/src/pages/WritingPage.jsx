import React from 'react';
import { Navigate } from 'react-router-dom';

export const WritingPage = () => <Navigate to="/languages?lang=fr&mode=write" replace />;

export default WritingPage;
