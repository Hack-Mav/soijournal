/**
 * Comprehensive validation and defensive programming utilities
 */

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface SanitizationOptions {
  allowHTML?: boolean;
  maxLength?: number;
  trimWhitespace?: boolean;
  escapeSpecialChars?: boolean;
}

/**
 * Type guard utilities
 */
export class TypeGuards {
  static isValidString(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0;
  }

  static isValidNumber(value: unknown): value is number {
    return typeof value === 'number' && !isNaN(value) && isFinite(value);
  }

  static isValidDate(value: unknown): value is Date {
    return value instanceof Date && !isNaN(value.getTime());
  }

  static isValidObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  static isValidArray(value: unknown): value is unknown[] {
    return Array.isArray(value);
  }

  static isValidUUID(value: unknown): value is string {
    if (!this.isValidString(value)) return false;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(value);
  }

  static isValidEmail(value: unknown): value is string {
    if (!this.isValidString(value)) return false;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value);
  }

  static isNonEmptyString(value: unknown): value is string {
    return this.isValidString(value) && value.trim().length > 0;
  }

  static hasValidLength(value: unknown, min: number, max?: number): boolean {
    if (!this.isValidString(value) && !this.isValidArray(value)) return false;
    const length = typeof value === 'string' ? value.length : value.length;
    return length >= min && (max === undefined || length <= max);
  }
}

/**
 * Input validation utilities
 */
export class InputValidator {
  static validateJournalEntry(content: unknown, mood?: unknown): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate content
    if (!TypeGuards.isNonEmptyString(content)) {
      errors.push('Content must be a non-empty string');
    } else {
      if (content.length > 1000000) {
        errors.push('Content exceeds maximum length of 1MB');
      } else if (content.length > 100000) {
        warnings.push('Content is very large, consider splitting into smaller entries');
      }

      // Check for potential XSS patterns
      if (/<script|javascript:|on\w+\s*=/.test(content.toLowerCase())) {
        errors.push('Content contains potentially unsafe script patterns');
      }
    }

    // Validate mood
    if (mood !== undefined && mood !== null) {
      if (!TypeGuards.isNonEmptyString(mood)) {
        errors.push('Mood must be a non-empty string if provided');
      } else if (mood.length > 50) {
        errors.push('Mood exceeds maximum length of 50 characters');
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }

  static validateBackupSchedule(schedule: unknown): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!TypeGuards.isValidObject(schedule)) {
      errors.push('Schedule must be an object');
      return { isValid: false, errors, warnings };
    }

    const s = schedule as Record<string, unknown>;

    // Validate frequency
    if (s.frequency && !['daily', 'weekly', 'monthly'].includes(s.frequency as string)) {
      errors.push('Frequency must be one of: daily, weekly, monthly');
    }

    // Validate time format
    if (s.timeOfDay && TypeGuards.isValidString(s.timeOfDay)) {
      const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;
      if (!timeRegex.test(s.timeOfDay)) {
        errors.push('Time must be in HH:MM format');
      }
    } else if (s.timeOfDay) {
      errors.push('Time must be a valid string');
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }

  static validateEncryptionKey(key: unknown): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!TypeGuards.isNonEmptyString(key)) {
      errors.push('Encryption key must be a non-empty string');
    } else if (key.length < 32) {
      errors.push('Encryption key is too short (minimum 32 characters)');
    } else if (key.length > 1000) {
      warnings.push('Encryption key is unusually long');
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }
}

/**
 * Input sanitization utilities
 */
export class InputSanitizer {
  static sanitizeString(input: unknown, options: SanitizationOptions = {}): string {
    if (!TypeGuards.isValidString(input)) {
      return '';
    }

    let sanitized = input;

    // Trim whitespace
    if (options.trimWhitespace !== false) {
      sanitized = sanitized.trim();
    }

    // Enforce maximum length
    if (options.maxLength && sanitized.length > options.maxLength) {
      sanitized = sanitized.substring(0, options.maxLength);
    }

    // Escape special characters
    if (options.escapeSpecialChars) {
      sanitized = sanitized
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');
    }

    // Remove HTML tags if not allowed
    if (!options.allowHTML) {
      sanitized = sanitized.replace(/<[^>]*>/g, '');
    }

    return sanitized;
  }

  static sanitizeForHTML(input: unknown): string {
    return this.sanitizeString(input, {
      allowHTML: false,
      maxLength: 100000,
      trimWhitespace: true,
      escapeSpecialChars: true
    });
  }

  static sanitizeForDatabase(input: unknown): string {
    if (!TypeGuards.isValidString(input)) {
      return '';
    }

    // Remove null bytes and control characters
    return input
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  static sanitizeFilename(filename: unknown): string {
    if (!TypeGuards.isValidString(filename)) {
      return 'unnamed';
    }

    return filename
      .replace(/[^a-zA-Z0-9.-]/g, '_')
      .replace(/_{2,}/g, '_')
      .replace(/^_|_$/g, '')
      .toLowerCase()
      .substring(0, 255);
  }
}

/**
 * Error handling utilities
 */
export class ErrorHandler {
  static createError(message: string, cause?: unknown): Error {
    const error = new Error(message);
    if (cause instanceof Error) {
      error.cause = cause;
    }
    return error;
  }

  static createValidationError(message: string, details: string[] = []): Error {
    const error = new Error(message);
    error.name = 'ValidationError';
    (error as any).details = details;
    return error;
  }

  static createNetworkError(message: string, status?: number, response?: string): Error {
    const error = new Error(message);
    error.name = 'NetworkError';
    (error as any).status = status;
    (error as any).response = response;
    return error;
  }

  static createEncryptionError(message: string, operation?: string): Error {
    const error = new Error(message);
    error.name = 'EncryptionError';
    (error as any).operation = operation;
    return error;
  }

  static createDatabaseError(message: string, operation?: string): Error {
    const error = new Error(message);
    error.name = 'DatabaseError';
    (error as any).operation = operation;
    return error;
  }

  static wrapError(error: unknown, context: string): Error {
    if (error instanceof Error) {
      return this.createError(`${context}: ${error.message}`, error);
    }
    return this.createError(`${context}: ${String(error)}`);
  }

  static getErrorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return String(error);
  }

  static getErrorDetails(error: unknown): Record<string, any> {
    if (error instanceof Error) {
      return {
        name: error.name,
        message: error.message,
        stack: error.stack,
        cause: error.cause,
        ...(error as any)
      };
    }
    return { message: String(error) };
  }
}

/**
 * Safe operation wrapper
 */
export class SafeOperation {
  static async safeAsync<T>(
    operation: () => Promise<T>,
    errorHandler?: (error: unknown) => T | Promise<T>,
    context?: string
  ): Promise<T | null> {
    try {
      return await operation();
    } catch (error) {
      console.error(`Safe operation failed${context ? ` in ${context}` : ''}:`, error);
      if (errorHandler) {
        try {
          return await errorHandler(error);
        } catch (handlerError) {
          console.error('Error handler also failed:', handlerError);
        }
      }
      return null;
    }
  }

  static safe<T>(
    operation: () => T,
    errorHandler?: (error: unknown) => T,
    context?: string
  ): T | null {
    try {
      return operation();
    } catch (error) {
      console.error(`Safe operation failed${context ? ` in ${context}` : ''}:`, error);
      if (errorHandler) {
        try {
          return errorHandler(error);
        } catch (handlerError) {
          console.error('Error handler also failed:', handlerError);
        }
      }
      return null;
    }
  }

  static async withRetry<T>(
    operation: () => Promise<T>,
    maxRetries: number = 3,
    delay: number = 1000,
    context?: string
  ): Promise<T> {
    let lastError: unknown;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;
        console.warn(`Attempt ${attempt} failed${context ? ` in ${context}` : ''}:`, error);
        
        if (attempt === maxRetries) {
          break;
        }
        
        // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, attempt - 1)));
      }
    }
    
    throw ErrorHandler.wrapError(lastError, `Operation failed after ${maxRetries} retries${context ? ` in ${context}` : ''}`);
  }
}

/**
 * Rate limiting utilities
 */
export class RateLimiter {
  private static limits = new Map<string, { count: number; resetTime: number }>();

  static isAllowed(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const limit = this.limits.get(key);

    if (!limit || now > limit.resetTime) {
      this.limits.set(key, { count: 1, resetTime: now + windowMs });
      return true;
    }

    if (limit.count >= maxRequests) {
      return false;
    }

    limit.count++;
    return true;
  }

  static getRemainingRequests(key: string, maxRequests: number, windowMs: number): number {
    const now = Date.now();
    const limit = this.limits.get(key);

    if (!limit || now > limit.resetTime) {
      return maxRequests;
    }

    return Math.max(0, maxRequests - limit.count);
  }

  static getResetTime(key: string): number | null {
    const limit = this.limits.get(key);
    return limit ? limit.resetTime : null;
  }

  static cleanup(): void {
    const now = Date.now();
    for (const [key, limit] of this.limits.entries()) {
      if (now > limit.resetTime) {
        this.limits.delete(key);
      }
    }
  }
}

/**
 * Security utilities
 */
export class SecurityUtils {
  static sanitizeForXSS(input: unknown): string {
    return InputSanitizer.sanitizeString(input, {
      allowHTML: false,
      escapeSpecialChars: true
    });
  }

  static validateCSRFToken(token: unknown): boolean {
    return TypeGuards.isNonEmptyString(token) && token.length >= 32;
  }

  static generateSecureToken(): string {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  static isSecureOrigin(): boolean {
    return window.isSecureContext || 
           window.location.protocol === 'https:' ||
           window.location.hostname === 'localhost' ||
           window.location.hostname === '127.0.0.1';
  }

  static validateContentSecurityPolicy(content: unknown): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!TypeGuards.isNonEmptyString(content)) {
      errors.push('Content must be a non-empty string');
      return { isValid: false, errors, warnings };
    }

    // Check for dangerous patterns
    const dangerousPatterns = [
      /<script[^>]*>/i,
      /javascript:/i,
      /on\w+\s*=/i,
      /data:\s*text\/html/i,
      /vbscript:/i,
      /<iframe[^>]*>/i,
      /<object[^>]*>/i,
      /<embed[^>]*>/i
    ];

    for (const pattern of dangerousPatterns) {
      if (pattern.test(content)) {
        errors.push('Content contains potentially dangerous script or embed patterns');
        break;
      }
    }

    // Check for excessive length
    if (content.length > 1000000) {
      errors.push('Content exceeds maximum allowed length');
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }
}
