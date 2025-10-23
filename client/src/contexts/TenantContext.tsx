import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';

interface TenantConfig {
  id: string;
  name: string;
  domain: string;
  logo?: string;
  primaryColor?: string;
  settings?: {
    allowRegistration?: boolean;
    requireTwoFactor?: boolean;
    sessionTimeout?: number;
    maxFileSize?: number;
    supportedFileTypes?: string[];
  };
}

interface TenantContextType {
  tenant: TenantConfig | null;
  updateTenant: (updates: Partial<TenantConfig>) => void;
  loading: boolean;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

export const useTenant = () => {
  const context = useContext(TenantContext);
  if (context === undefined) {
    throw new Error('useTenant must be used within a TenantProvider');
  }
  return context;
};

export const TenantProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [tenant, setTenant] = useState<TenantConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.tenant) {
      setTenant(user.tenant);
      applyTenantTheme(user.tenant);
      setLoading(false);
    } else {
      setLoading(false);
    }
  }, [user]);

  const applyTenantTheme = (tenantConfig: TenantConfig) => {
    const root = document.documentElement;
    
    if (tenantConfig.primaryColor) {
      root.style.setProperty('--color-primary-500', tenantConfig.primaryColor);
      root.style.setProperty('--color-primary-700', adjustColor(tenantConfig.primaryColor, -20));
      root.style.setProperty('--color-primary-900', adjustColor(tenantConfig.primaryColor, -40));
    }

    if (tenantConfig.logo) {
      const favicon = document.querySelector('link[rel="icon"]') as HTMLLinkElement;
      if (favicon) {
        favicon.href = tenantConfig.logo;
      }
    }
  };

  const adjustColor = (color: string, amount: number) => {
    // Simple color adjustment - in a real app, you'd want a more sophisticated color manipulation library
    const hex = color.replace('#', '');
    const num = parseInt(hex, 16);
    const r = Math.max(0, Math.min(255, (num >> 16) + amount));
    const g = Math.max(0, Math.min(255, (num >> 8 & 0x00FF) + amount));
    const b = Math.max(0, Math.min(255, (num & 0x0000FF) + amount));
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
  };

  const updateTenant = (updates: Partial<TenantConfig>) => {
    if (tenant) {
      const updatedTenant = { ...tenant, ...updates };
      setTenant(updatedTenant);
      
      // Apply updated theme
      if (updates.primaryColor || updates.logo) {
        applyTenantTheme(updatedTenant);
      }
    }
  };

  const value = {
    tenant,
    updateTenant,
    loading,
  };

  return (
    <TenantContext.Provider value={value}>
      {children}
    </TenantContext.Provider>
  );
};