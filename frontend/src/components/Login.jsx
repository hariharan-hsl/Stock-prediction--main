import { useState } from 'react';
import { FiMail, FiLock } from 'react-icons/fi';
import './Auth.css';

export default function Login({ onNavigate, onLoginSuccess }) {
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.email || !formData.password) {
      setError('Please fill in all fields');
      return;
    }

    const users = JSON.parse(localStorage.getItem('users') || '[]');
    const user = users.find(u => u.email === formData.email && u.password === formData.password);

    if (!user) {
      setError('Invalid email or password');
      return;
    }

    onLoginSuccess(user);
  };

  return (
    <div className="auth-container fade-in-up">
      <div className="auth-card glass-card">
        <h2 className="auth-title">Welcome Back</h2>
        <p className="auth-subtitle">Login to StockPulse AI Dashboard</p>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="input-group">
            <FiMail className="input-icon" />
            <input
              type="email"
              name="email"
              placeholder="Email"
              value={formData.email}
              onChange={handleChange}
            />
          </div>

          <div className="input-group">
            <FiLock className="input-icon" />
            <input
              type="password"
              name="password"
              placeholder="Password"
              value={formData.password}
              onChange={handleChange}
            />
          </div>

          <button type="submit" className="auth-btn">Login</button>
        </form>

        <p className="auth-switch">
          Don't have an account?{' '}
          <button onClick={() => onNavigate('register')} className="switch-btn">Register here</button>
        </p>
      </div>
    </div>
  );
}
