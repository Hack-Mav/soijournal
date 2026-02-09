/**
 * Error boundary utilities and components for graceful error handling
 */

import { ErrorHandler, SafeOperation } from './validation';

export interface ErrorReport {
  id: string;
  timestamp: string;
  error: {
    name: string;
    message: string;
    stack?: string;
    cause?: unknown;
  };
  context: {
    component?: string;
    operation?: string;
    userAgent: string;
    url: string;
    userId?: string;
  };
  severity: 'low' | 'medium' | 'high' | 'critical';
  resolved: boolean;
}

export class ErrorBoundaryManager {
  private static instance: ErrorBoundaryManager;
  private errorReports: Map<string, ErrorReport> = new Map();
  private errorCallbacks: Array<(report: ErrorReport) => void> = [];
  private maxReports = 100;

  static getInstance(): ErrorBoundaryManager {
    if (!ErrorBoundaryManager.instance) {
      ErrorBoundaryManager.instance = new ErrorBoundaryManager();
    }
    return ErrorBoundaryManager.instance;
  }

  /**
   * Report an error with context
   */
  reportError(
    error: unknown,
    context: {
      component?: string;
      operation?: string;
      severity?: 'low' | 'medium' | 'high' | 'critical';
    } = {}
  ): ErrorReport {
    const id = crypto.randomUUID();
    const timestamp = new Date().toISOString();
    
    const errorDetails = ErrorHandler.getErrorDetails(error);
    const report: ErrorReport = {
      id,
      timestamp,
      error: {
        name: errorDetails.name || 'UnknownError',
        message: errorDetails.message || 'Unknown error occurred',
        stack: errorDetails.stack,
        cause: errorDetails.cause
      },
      context: {
        component: context.component,
        operation: context.operation,
        userAgent: navigator.userAgent,
        url: window.location.href,
        userId: this.getUserId()
      },
      severity: context.severity || this.determineSeverity(error),
      resolved: false
    };

    // Store report
    this.errorReports.set(id, report);
    
    // Cleanup old reports if needed
    this.cleanupOldReports();
    
    // Notify callbacks
    this.notifyCallbacks(report);
    
    // Log to console
    this.logError(report);
    
    return report;
  }

  /**
   * Register error callback
   */
  onError(callback: (report: ErrorReport) => void): () => void {
    this.errorCallbacks.push(callback);
    
    // Return unsubscribe function
    return () => {
      const index = this.errorCallbacks.indexOf(callback);
      if (index > -1) {
        this.errorCallbacks.splice(index, 1);
      }
    };
  }

  /**
   * Get all error reports
   */
  getErrorReports(): ErrorReport[] {
    return Array.from(this.errorReports.values()).sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  /**
   * Get error report by ID
   */
  getErrorReport(id: string): ErrorReport | undefined {
    return this.errorReports.get(id);
  }

  /**
   * Mark error as resolved
   */
  resolveError(id: string): boolean {
    const report = this.errorReports.get(id);
    if (report) {
      report.resolved = true;
      this.notifyCallbacks(report);
      return true;
    }
    return false;
  }

  /**
   * Clear all error reports
   */
  clearReports(): void {
    this.errorReports.clear();
  }

  /**
   * Wrap async function with error boundary
   */
  async wrapAsync<T>(
    fn: () => Promise<T>,
    context: {
      component?: string;
      operation?: string;
      fallback?: T;
      rethrow?: boolean;
    } = {}
  ): Promise<T | null> {
    try {
      return await fn();
    } catch (error) {
      this.reportError(error, {
        component: context.component,
        operation: context.operation,
        severity: 'medium'
      });

      if (context.rethrow) {
        throw error;
      }

      if (context.fallback !== undefined) {
        return context.fallback;
      }

      return null;
    }
  }

  /**
   * Wrap sync function with error boundary
   */
  wrap<T>(
    fn: () => T,
    context: {
      component?: string;
      operation?: string;
      fallback?: T;
      rethrow?: boolean;
    } = {}
  ): T | null {
    try {
      return fn();
    } catch (error) {
      this.reportError(error, {
        component: context.component,
        operation: context.operation,
        severity: 'medium'
      });

      if (context.rethrow) {
        throw error;
      }

      if (context.fallback !== undefined) {
        return context.fallback;
      }

      return null;
    }
  }

  private determineSeverity(error: unknown): 'low' | 'medium' | 'high' | 'critical' {
    if (error instanceof Error) {
      // Network errors are usually medium severity
      if (error.name === 'NetworkError' || error.message.includes('fetch')) {
        return 'medium';
      }
      
      // Security and encryption errors are high severity
      if (error.name === 'EncryptionError' || error.name === 'SecurityError') {
        return 'high';
      }
      
      // Database errors can be critical
      if (error.name === 'DatabaseError') {
        return 'critical';
      }
      
      // Validation errors are low severity
      if (error.name === 'ValidationError') {
        return 'low';
      }
    }
    
    return 'medium';
  }

  private getUserId(): string | undefined {
    try {
      return localStorage.getItem('soljournal_user_id') || undefined;
    } catch {
      return undefined;
    }
  }

  private cleanupOldReports(): void {
    if (this.errorReports.size > this.maxReports) {
      const reports = Array.from(this.errorReports.entries())
        .sort(([, a], [, b]) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      
      const toDelete = reports.slice(0, this.errorReports.size - this.maxReports);
      toDelete.forEach(([id]) => this.errorReports.delete(id));
    }
  }

  private notifyCallbacks(report: ErrorReport): void {
    this.errorCallbacks.forEach(callback => {
      try {
        callback(report);
      } catch (callbackError) {
        console.error('Error in error callback:', callbackError);
      }
    });
  }

  private logError(report: ErrorReport): void {
    const logMessage = `[${report.severity.toUpperCase()}] ${report.context.component || 'Unknown'}:${report.context.operation || 'Unknown'} - ${report.error.message}`;
    
    switch (report.severity) {
      case 'critical':
        console.error(logMessage, report);
        break;
      case 'high':
        console.error(logMessage, report);
        break;
      case 'medium':
        console.warn(logMessage, report);
        break;
      case 'low':
        console.info(logMessage, report);
        break;
    }
  }
}

/**
 * React-like error boundary for Svelte components
 */
export class ComponentErrorBoundary {
  private errorBoundaryManager = ErrorBoundaryManager.getInstance();
  private componentName: string;

  constructor(componentName: string) {
    this.componentName = componentName;
  }

  /**
   * Execute function with component error boundary
   */
  execute<T>(fn: () => T, fallback?: T): T | null {
    return this.errorBoundaryManager.wrap(fn, {
      component: this.componentName,
      fallback
    });
  }

  /**
   * Execute async function with component error boundary
   */
  async executeAsync<T>(fn: () => Promise<T>, fallback?: T): Promise<T | null> {
    return this.errorBoundaryManager.wrapAsync(fn, {
      component: this.componentName,
      fallback
    });
  }
}

/**
 * Global error handlers
 */
export class GlobalErrorHandler {
  private static initialized = false;

  static initialize(): void {
    if (GlobalErrorHandler.initialized) {
      return;
    }

    const errorBoundaryManager = ErrorBoundaryManager.getInstance();

    // Handle uncaught JavaScript errors
    window.addEventListener('error', (event) => {
      errorBoundaryManager.reportError(event.error, {
        component: 'Global',
        operation: 'uncaughtError',
        severity: 'high'
      });
    });

    // Handle unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      errorBoundaryManager.reportError(event.reason, {
        component: 'Global',
        operation: 'unhandledPromiseRejection',
        severity: 'high'
      });
    });

    // Handle resource loading errors
    window.addEventListener('error', (event) => {
      if (event.target !== window) {
        errorBoundaryManager.reportError(new Error(`Failed to load resource: ${(event.target as any)?.src || (event.target as any)?.href}`), {
          component: 'Global',
          operation: 'resourceLoadError',
          severity: 'medium'
        });
      }
    }, true);

    GlobalErrorHandler.initialized = true;
  }
}

/**
 * Performance monitoring with error handling
 */
export class PerformanceMonitor {
  private static operations = new Map<string, number>();

  static startOperation(name: string): void {
    this.operations.set(name, performance.now());
  }

  static endOperation(name: string, threshold: number = 1000): void {
    const startTime = this.operations.get(name);
    if (startTime) {
      const duration = performance.now() - startTime;
      this.operations.delete(name);

      if (duration > threshold) {
        ErrorBoundaryManager.getInstance().reportError(
          new Error(`Performance warning: ${name} took ${duration.toFixed(2)}ms (threshold: ${threshold}ms)`),
          {
            component: 'Performance',
            operation: name,
            severity: 'low'
          }
        );
      }
    }
  }
}

/**
 * Network error boundary
 */
export class NetworkErrorBoundary {
  private errorBoundaryManager = ErrorBoundaryManager.getInstance();

  async fetchWithBoundary(
    input: RequestInfo | URL,
    init?: RequestInit & { 
      timeout?: number;
      retries?: number;
      fallbackResponse?: Response;
    }
  ): Promise<Response> {
    const { timeout = 10000, retries = 3, fallbackResponse, ...fetchInit } = init || {};

    return SafeOperation.withRetry(
      async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeout);

        try {
          const response = await fetch(input, {
            ...fetchInit,
            signal: controller.signal
          });

          clearTimeout(timeoutId);

          if (!response.ok) {
            throw ErrorHandler.createNetworkError(
              `HTTP ${response.status}: ${response.statusText}`,
              response.status,
              await response.text().catch(() => 'No response body')
            );
          }

          return response;
        } catch (error) {
          clearTimeout(timeoutId);
          
          if (error instanceof Error && error.name === 'AbortError') {
            throw ErrorHandler.createNetworkError('Request timeout', undefined, 'Request timed out');
          }
          
          throw error;
        }
      },
      retries,
      1000,
      'network-fetch'
    ).catch(error => {
      this.errorBoundaryManager.reportError(error, {
        component: 'Network',
        operation: 'fetch',
        severity: 'medium'
      });

      if (fallbackResponse) {
        return fallbackResponse;
      }

      throw error;
    });
  }
}

// Export singleton instances
export const errorBoundaryManager = ErrorBoundaryManager.getInstance();
export const networkErrorBoundary = new NetworkErrorBoundary();
