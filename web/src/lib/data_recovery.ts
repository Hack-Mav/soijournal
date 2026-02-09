import { DatabaseService } from './database';
import { KeyManager } from './key_manager';

/**
 * Utility functions for data recovery and cleanup
 */
export class DataRecovery {
  /**
   * Analyze database for corrupted entries and provide recovery options
   */
  static async analyzeDatabase(): Promise<{
    totalEntries: number;
    corruptedEntries: number;
    legacyEntries: number;
    recoverableEntries: number;
    details: Array<{
      id: string;
      createdAt: string;
      issue: 'corrupted' | 'legacy' | 'missing_content';
      canRecover: boolean;
      suggestedAction: string;
    }>;
  }> {
    const db = new DatabaseService();
    await db.initialize();
    
    const allEntries = await db.getAllEntries();
    const details = [];
    
    for (const entry of allEntries) {
      if (entry.content_encrypted.includes('[CORRUPTED DATA]')) {
        details.push({
          id: entry.id,
          createdAt: entry.createdAt,
          issue: 'corrupted' as const,
          canRecover: false,
          suggestedAction: 'Delete entry - data is permanently corrupted'
        });
      } else if (entry.content_encrypted.length < 20 && !/^[A-Za-z0-9+/]*={0,2}$/.test(entry.content_encrypted)) {
        details.push({
          id: entry.id,
          createdAt: entry.createdAt,
          issue: 'legacy' as const,
          canRecover: true,
          suggestedAction: 'Entry will be automatically encrypted on next edit'
        });
      }
    }
    
    const corruptedEntries = details.filter(d => d.issue === 'corrupted').length;
    const legacyEntries = details.filter(d => d.issue === 'legacy').length;
    const recoverableEntries = details.filter(d => d.canRecover).length;
    
    return {
      totalEntries: allEntries.length,
      corruptedEntries,
      legacyEntries,
      recoverableEntries,
      details
    };
  }

  /**
   * Clean up corrupted entries
   */
  static async cleanupCorruptedEntries(): Promise<{
    deletedCount: number;
    errors: string[];
  }> {
    const db = new DatabaseService();
    await db.initialize();
    
    const errors: string[] = [];
    let deletedCount = 0;
    
    try {
      deletedCount = await db.clearCorruptedEntries();
    } catch (error) {
      errors.push(`Failed to clear corrupted entries: ${error.message}`);
    }
    
    return {
      deletedCount,
      errors
    };
  }

  /**
   * Reset all encryption keys and database (for severe corruption cases)
   */
  static async resetAllData(): Promise<void> {
    console.warn('Performing complete data reset - this will delete all data');
    
    // Clear all keys
    KeyManager.clearAllKeys();
    
    // Clear all database data
    const db = new DatabaseService();
    await db.clearAllData();
    
    console.log('All data has been reset. You can now start fresh.');
  }

  /**
   * Export corrupted entries for manual recovery
   */
  static async exportCorruptedEntries(): Promise<string> {
    const db = new DatabaseService();
    await db.initialize();
    
    const allEntries = await db.getAllEntries();
    const corruptedEntries = allEntries.filter(entry => 
      entry.content_encrypted.includes('[CORRUPTED DATA]')
    );
    
    const exportData = {
      exportDate: new Date().toISOString(),
      corruptedCount: corruptedEntries.length,
      entries: corruptedEntries.map(entry => ({
        id: entry.id,
        createdAt: entry.createdAt,
        mood: entry.mood,
        error: entry.content_encrypted
      }))
    };
    
    return JSON.stringify(exportData, null, 2);
  }

  /**
   * Attempt to repair entries with missing encryption keys
   */
  static async repairMissingKeys(): Promise<{
    repairedCount: number;
    errors: string[];
  }> {
    const db = new DatabaseService();
    await db.initialize();
    
    const allEntries = await db.getAllEntries();
    const errors: string[] = [];
    let repairedCount = 0;
    
    for (const entry of allEntries) {
      // Try to access the entry to trigger key regeneration if needed
      try {
        const retrievedEntry = await db.getEntry(entry.id);
        if (retrievedEntry && !retrievedEntry.content_encrypted.includes('[CORRUPTED DATA]')) {
          repairedCount++;
        }
      } catch (error) {
        errors.push(`Failed to repair entry ${entry.id}: ${error.message}`);
      }
    }
    
    return {
      repairedCount,
      errors
    };
  }

  /**
   * Get database health status
   */
  static async getDatabaseHealth(): Promise<{
    status: 'healthy' | 'warning' | 'critical';
    issues: string[];
    recommendations: string[];
  }> {
    const analysis = await this.analyzeDatabase();
    const issues: string[] = [];
    const recommendations: string[] = [];
    
    if (analysis.corruptedEntries > 0) {
      issues.push(`${analysis.corruptedEntries} corrupted entries found`);
      recommendations.push('Run cleanup to remove corrupted entries');
    }
    
    if (analysis.legacyEntries > 0) {
      issues.push(`${analysis.legacyEntries} legacy unencrypted entries found`);
      recommendations.push('Edit legacy entries to encrypt them');
    }
    
    // Determine overall health
    let status: 'healthy' | 'warning' | 'critical' = 'healthy';
    
    if (analysis.corruptedEntries > analysis.totalEntries * 0.5) {
      status = 'critical';
      recommendations.push('Consider resetting all data if most entries are corrupted');
    } else if (issues.length > 0) {
      status = 'warning';
    }
    
    return {
      status,
      issues,
      recommendations
    };
  }
}
