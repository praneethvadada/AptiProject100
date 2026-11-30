// Live classes: trainers run them for their own batches.
import { Route, Routes } from 'react-router-dom';
import { LiveList } from './LiveList';
import { LivePage } from './LivePage';
import { Projector } from './Projector';

export const LiveRoutes = () => <Routes><Route index element={<LiveList />} /><Route path=":id" element={<LivePage />} /><Route path=":id/projector" element={<Projector />} /></Routes>;
