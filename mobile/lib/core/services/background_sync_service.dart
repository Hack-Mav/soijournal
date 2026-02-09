import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:workmanager/workmanager.dart';
import 'database_service.dart';
import 'sync_service.dart';

@pragma('vm:entry-point')
void backgroundSyncDispatcher() {
  Workmanager().executeTask((task, inputData) async {
    try {
      switch (task) {
        case 'backgroundSync':
          await BackgroundSyncService.performBackgroundSync();
          return true;
        case 'periodicSync':
          await BackgroundSyncService.performPeriodicSync();
          return true;
        default:
          return false;
      }
    } catch (e) {
      debugPrint('Background sync error: $e');
      return false;
    }
  });
}

class BackgroundSyncService {
  static const String _backgroundSyncTask = 'backgroundSync';
  static const String _periodicSyncTask = 'periodicSync';
  
  static bool _isInitialized = false;
  static final StreamController<SyncStatus> _statusController = 
      StreamController<SyncStatus>.broadcast();
  
  static Stream<SyncStatus> get syncStatus => _statusController.stream;

  static Future<void> initialize() async {
    if (_isInitialized) return;

    try {
      await Workmanager().initialize(
        backgroundSyncDispatcher,
        isInDebugMode: kDebugMode,
      );

      await _registerTasks();
      _isInitialized = true;
      
      debugPrint('Background sync service initialized');
    } catch (e) {
      debugPrint('Failed to initialize background sync: $e');
    }
  }

  static Future<void> _registerTasks() async {
    await Workmanager().registerPeriodicTask(
      _periodicSyncTask,
      _periodicSyncTask,
      frequency: const Duration(hours: 6),
      constraints: Constraints(
        networkType: NetworkType.connected,
        requiresCharging: false,
      ),
    );

    await Workmanager().registerOneOffTask(
      '$_backgroundSyncTask-${DateTime.now().millisecondsSinceEpoch}',
      _backgroundSyncTask,
      initialDelay: const Duration(minutes: 5),
      constraints: Constraints(
        networkType: NetworkType.connected,
        requiresCharging: false,
      ),
    );
  }

  static Future<void> scheduleImmediateSync() async {
    try {
      await Workmanager().registerOneOffTask(
        '$_backgroundSyncTask-immediate-${DateTime.now().millisecondsSinceEpoch}',
        _backgroundSyncTask,
        initialDelay: Duration.zero,
        constraints: Constraints(
          networkType: NetworkType.connected,
          requiresCharging: false,
        ),
      );
      
      _emitStatus(SyncStatus.scheduled);
    } catch (e) {
      debugPrint('Failed to schedule immediate sync: $e');
      _emitStatus(SyncStatus.failed);
    }
  }

  static Future<void> cancelAllTasks() async {
    try {
      await Workmanager().cancelAll();
      debugPrint('All background sync tasks cancelled');
    } catch (e) {
      debugPrint('Failed to cancel background tasks: $e');
    }
  }

  static Future<void> performBackgroundSync() async {
    try {
      _emitStatus(SyncStatus.syncing);
      
      final pendingTasks = await DatabaseService.getPendingSyncTasks();
      
      if (pendingTasks.isEmpty) {
        _emitStatus(SyncStatus.completed);
        return;
      }

      int successCount = 0;
      int failureCount = 0;

      for (final task in pendingTasks) {
        try {
          await SyncService.processSyncTask(task);
          successCount++;
        } catch (e) {
          failureCount++;
          debugPrint('Sync task failed: ${task.id}, error: $e');
        }
      }

      if (failureCount == 0) {
        _emitStatus(SyncStatus.completed);
      } else {
        _emitStatus(SyncStatus.partial);
      }

      debugPrint('Background sync completed: $successCount success, $failureCount failed');
    } catch (e) {
      debugPrint('Background sync failed: $e');
      _emitStatus(SyncStatus.failed);
    }
  }

  static Future<void> performPeriodicSync() async {
    try {
      _emitStatus(SyncStatus.syncing);
      
      await SyncService.syncJournalEntries();
      await SyncService.syncUserPreferences();
      await SyncService.cleanupOldSyncData();
      
      _emitStatus(SyncStatus.completed);
      debugPrint('Periodic sync completed successfully');
    } catch (e) {
      debugPrint('Periodic sync failed: $e');
      _emitStatus(SyncStatus.failed);
    }
  }

  static Future<void> syncOfflineChanges() async {
    try {
      final offlineEntries = await DatabaseService.getOfflineJournalEntries();
      
      if (offlineEntries.isEmpty) return;

      _emitStatus(SyncStatus.syncing);
      
      int syncedCount = 0;

      for (final entry in offlineEntries) {
        try {
          await SyncService.syncJournalEntry(entry);
          syncedCount++;
        } catch (e) {
          debugPrint('Failed to sync entry ${entry.id}: $e');
        }
      }

      _emitStatus(SyncStatus.completed);
      debugPrint('Offline sync completed: $syncedCount entries synced');
    } catch (e) {
      debugPrint('Offline sync failed: $e');
      _emitStatus(SyncStatus.failed);
    }
  }

  static Future<bool> isNetworkAvailable() async {
    try {
      // Simple connectivity check without internet_address package
      return true; // Placeholder - implement proper connectivity check
    } catch (e) {
      return false;
    }
  }

  static Future<void> optimizeSyncSchedule() async {
    try {
      final lastSyncTime = await DatabaseService.getLastSyncTime();
      final now = DateTime.now();
      
      if (lastSyncTime == null) {
        await scheduleImmediateSync();
        return;
      }

      final timeSinceLastSync = now.difference(lastSyncTime);
      
      if (timeSinceLastSync.inHours > 24) {
        await scheduleImmediateSync();
      }
    } catch (e) {
      debugPrint('Failed to optimize sync schedule: $e');
    }
  }

  static Future<SyncStatistics> getSyncStatistics() async {
    try {
      final totalTasks = await DatabaseService.getTotalSyncTasks();
      final completedTasks = (await DatabaseService.getCompletedSyncTasks()).length;
      final failedTasks = (await DatabaseService.getFailedSyncTasks()).length;
      final pendingTasks = (await DatabaseService.getPendingSyncTasks()).length;
      
      return SyncStatistics(
        totalTasks: totalTasks,
        completedTasks: completedTasks,
        failedTasks: failedTasks,
        pendingTasks: pendingTasks,
        lastSyncTime: await DatabaseService.getLastSyncTime(),
      );
    } catch (e) {
      debugPrint('Failed to get sync statistics: $e');
      return SyncStatistics(
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        pendingTasks: 0,
        lastSyncTime: null,
      );
    }
  }

  static void _emitStatus(SyncStatus status) {
    _statusController.add(status);
  }

  static void dispose() {
    _statusController.close();
  }
}

enum SyncStatus {
  idle,
  scheduled,
  syncing,
  completed,
  partial,
  failed,
}

class SyncStatistics {
  final int totalTasks;
  final int completedTasks;
  final int failedTasks;
  final int pendingTasks;
  final DateTime? lastSyncTime;

  const SyncStatistics({
    required this.totalTasks,
    required this.completedTasks,
    required this.failedTasks,
    required this.pendingTasks,
    this.lastSyncTime,
  });

  double get successRate {
    if (totalTasks == 0) return 0.0;
    return completedTasks / totalTasks;
  }

  bool get hasPendingTasks => pendingTasks > 0;
  bool get hasFailedTasks => failedTasks > 0;
}

class SyncWorker {
  final String id;
  final String taskType;
  final Map<String, dynamic> data;
  final DateTime createdAt;
  final DateTime? executedAt;
  final bool isCompleted;
  final String? error;

  const SyncWorker({
    required this.id,
    required this.taskType,
    required this.data,
    required this.createdAt,
    this.executedAt,
    this.isCompleted = false,
    this.error,
  });

  factory SyncWorker.fromJson(Map<String, dynamic> json) {
    return SyncWorker(
      id: json['id'],
      taskType: json['taskType'],
      data: json['data'],
      createdAt: DateTime.parse(json['createdAt']),
      executedAt: json['executedAt'] != null 
          ? DateTime.parse(json['executedAt']) 
          : null,
      isCompleted: json['isCompleted'] ?? false,
      error: json['error'],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'taskType': taskType,
      'data': data,
      'createdAt': createdAt.toIso8601String(),
      'executedAt': executedAt?.toIso8601String(),
      'isCompleted': isCompleted,
      'error': error,
    };
  }

  SyncWorker copyWith({
    String? id,
    String? taskType,
    Map<String, dynamic>? data,
    DateTime? createdAt,
    DateTime? executedAt,
    bool? isCompleted,
    String? error,
  }) {
    return SyncWorker(
      id: id ?? this.id,
      taskType: taskType ?? this.taskType,
      data: data ?? this.data,
      createdAt: createdAt ?? this.createdAt,
      executedAt: executedAt ?? this.executedAt,
      isCompleted: isCompleted ?? this.isCompleted,
      error: error ?? this.error,
    );
  }
}

class BackgroundSyncQueue {
  static final List<SyncWorker> _workers = [];
  static final StreamController<SyncWorker> _workerController = 
      StreamController<SyncWorker>.broadcast();
  
  static Stream<SyncWorker> get workerUpdates => _workerController.stream;

  static void addWorker(SyncWorker worker) {
    _workers.add(worker);
    _workerController.add(worker);
  }

  static void removeWorker(String workerId) {
    _workers.removeWhere((worker) => worker.id == workerId);
  }

  static SyncWorker? getWorker(String workerId) {
    try {
      return _workers.firstWhere((worker) => worker.id == workerId);
    } catch (e) {
      return null;
    }
  }

  static List<SyncWorker> getPendingWorkers() {
    return _workers.where((worker) => !worker.isCompleted).toList();
  }

  static List<SyncWorker> getCompletedWorkers() {
    return _workers.where((worker) => worker.isCompleted).toList();
  }

  static void clearCompletedWorkers() {
    _workers.removeWhere((worker) => worker.isCompleted);
  }

  static void clearAllWorkers() {
    _workers.clear();
  }
}
