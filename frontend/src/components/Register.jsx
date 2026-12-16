import { useState } from 'react';
import { FiUser, FiMail, FiPhone, FiLock } from 'react-icons/fi';
import './Auth.css';

export default function Register({ onNavigate }) {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    phone: '',
    password: ''
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  const validate = () => {
    const newErrors = {};
    if (!/^[a-zA-Z0-9_]{3,}$/.test(formData.username)) {
      newErrors.username = 'Min 3 chars, letters/numbers/underscore only';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Invalid email format';
    }
    if (!/^[6-9]\d{9}$/.test(formData.phone)) {
      newErrors.phone = '10-digit Indian mobile starting with 6-9';
    }
    if (formData.password.length < 6) {
      newErrors.password = 'Min 6 chars required';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: '' });
    setSubmitError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const users = JSON.parse(localStorage.getItem('users') || '[]');
    if (users.find(u => u.email === formData.email)) {
      setSubmitError('Email already registered');
      return;
    }

    users.push(formData);
    localStorage.setItem('users', JSON.stringify(users));
    onNavigate('login');
  };

  return (
    <div className="auth-container fade-in-up">
      <div className="auth-card glass-card">
        <h2 className="auth-title">Create Account</h2>
        <p className="auth-subtitle">Join StockPulse AI Dashboard</p>

        {submitError && <div className="auth-error">{submitError}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="input-group">
            <FiUser className="input-icon" />
            <input
              type="text"
              name="username"
              placeholder="Username"
              value={formData.username}
              onChange={handleChange}
            />
            {errors.username && <span className="error-text">{errors.username}</span>}
          </div>

          <div className="input-group">
            <FiMail className="input-icon" />
            <input
              type="email"
              name="email"
              placeholder="Email"
              value={formData.email}
              onChange={handleChange}
            />
            {errors.email && <span className="error-text">{errors.email}</span>}
          </div>

          <div className="input-group">
            <FiPhone className="input-icon" />
            <input
              type="text"
              name="phone"
              placeholder="Phone (e.g. 9876543210)"
              value={formData.phone}
              onChange={handleChange}
            />
            {errors.phone && <span className="error-text">{errors.phone}</span>}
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
            {errors.password && <span className="error-text">{errors.password}</span>}
          </div>

          <button type="submit" className="auth-btn">Register</button>
        </form>

        <p className="auth-switch">
          Already have an account?{' '}
          <button onClick={() => onNavigate('login')} className="switch-btn">Login here</button>
        </p>
      </div>
    </div>
  );
}
