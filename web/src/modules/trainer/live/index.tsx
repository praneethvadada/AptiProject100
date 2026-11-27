// Live classes: trainers run them for their own batches.
import { Route, Routes } from 'react-router-dom';
import { LiveList } from './LiveList';
import { LivePage } from './LivePage';

export const LiveRoutes = () => <Routes><Route index element={<LiveList />} /><Route path=":id" element={<LivePage />} /></Routes>;
