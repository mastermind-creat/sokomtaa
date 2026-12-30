import axios from 'axios';
import { useUIStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';

const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || '/api',
    headers: {
        'Accept': 'application/json',
    },
});

let requestCount = 0;

// Request interceptor
api.interceptors.request.use((config) => {
    if (typeof window !== 'undefined') {
        // Read token from Zustand persisted store (always in sync after page refresh)
        let token: string | null = null;
        try {
            const authStorage = localStorage.getItem('sokomtaa-auth-storage');
            if (authStorage) {
                const parsed = JSON.parse(authStorage);
                token = parsed?.state?.token ?? null;
            }
        } catch {
            token = localStorage.getItem('sokomtaa_token');
        }

        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        
        // Only show global loader for mutations (non-GET requests) unless silent is true
        if (config.method && config.method.toUpperCase() !== 'GET' && !(config as any).silent) {
            requestCount++;
            useUIStore.getState().setIsGlobalLoading(true);
        }
    }
    return config;
});

// Response interceptor
api.interceptors.response.use(
    (response) => {
        if (typeof window !== 'undefined') {
            if (response.config.method && response.config.method.toUpperCase() !== 'GET' && !(response.config as any).silent) {
                requestCount = Math.max(0, requestCount - 1);
                if (requestCount === 0) useUIStore.getState().setIsGlobalLoading(false);
            }
        }
        return response.data;
    },
    (error) => {
        if (typeof window !== 'undefined') {
            if (error.config?.method && error.config.method.toUpperCase() !== 'GET' && !(error.config as any).silent) {
                requestCount = Math.max(0, requestCount - 1);
                if (requestCount === 0) useUIStore.getState().setIsGlobalLoading(false);
            }
        }
        
        if (error.response?.status === 401) {
            if (typeof window !== 'undefined') {
                // Clear the Zustand store which also clears persisted storage
                useAuthStore.getState().logout();
                window.location.href = '/login';
            }
        }
        return Promise.reject(error.response?.data || error.message);
    }
);

export default api;
