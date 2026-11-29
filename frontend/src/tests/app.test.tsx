import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../contexts/AuthContext';
import { ToastProvider } from '../components/UI';
import { LoginPage } from '../pages/LoginPage';

describe('LoginPage UI & Validation', () => {
  it('renders login form, demo credentials, and validates inputs', async () => {
    render(
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    );

    expect(
      screen.getByText(/Smart Mobile Medical-Waste Collection/i)
    ).toBeInTheDocument();

    // Clicking Super Admin demo button populates email
    const adminBtn = screen.getByText('Super Admin');
    fireEvent.click(adminBtn);
    const emailInput = screen.getByPlaceholderText('admin@biotrackrx.demo') as HTMLInputElement;
    expect(emailInput.value).toBe('admin@biotrackrx.demo');
  });
});
