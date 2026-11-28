// Tests: shared by trainers (their own batches) and administrators (every student).
import { Route, Routes } from 'react-router-dom';
import { NewTest } from './NewTest';
import { TestList } from './TestList';
import { TestPage } from './TestPage';

export const TestRoutes = () => <Routes><Route index element={<TestList />} /><Route path="new" element={<NewTest />} /><Route path=":id" element={<TestPage />} /></Routes>;
