import 'package:uuid/uuid.dart';

class SyncTask {
  final String id;
  final String type;
  final Map<String, dynamic> data;
  final DateTime createdAt;
  final DateTime? scheduledAt;
  final DateTime? executedAt;
  final SyncTaskStatus status;
  final int retryCount;
  final String? error;
  final int priority;

  const SyncTask({
    required this.id,
    required this.type,
    required this.data,
    required this.createdAt,
    this.scheduledAt,
    this.executedAt,
    this.status = SyncTaskStatus.pending,
    this.retryCount = 0,
    this.error,
    this.priority = 0,
  });

  factory SyncTask.create({
    required String type,
    required Map<String, dynamic> data,
    DateTime? scheduledAt,
    int priority = 0,
  }) {
    return SyncTask(
      id: const Uuid().v4(),
      type: type,
      data: data,
      createdAt: DateTime.now(),
      scheduledAt: scheduledAt,
      priority: priority,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'type': type,
      'data': data,
      'createdAt': createdAt.toIso8601String(),
      'scheduledAt': scheduledAt?.toIso8601String(),
      'executedAt': executedAt?.toIso8601String(),
      'status': status.name,
      'retryCount': retryCount,
      'error': error,
      'priority': priority,
    };
  }

  factory SyncTask.fromJson(Map<String, dynamic> json) {
    return SyncTask(
      id: json['id'],
      type: json['type'],
      data: json['data'] as Map<String, dynamic>,
      createdAt: DateTime.parse(json['createdAt']),
      scheduledAt: json['scheduledAt'] != null 
          ? DateTime.parse(json['scheduledAt']) 
          : null,
      executedAt: json['executedAt'] != null 
          ? DateTime.parse(json['executedAt']) 
          : null,
      status: SyncTaskStatus.values.firstWhere(
        (status) => status.name == json['status'],
        orElse: () => SyncTaskStatus.pending,
      ),
      retryCount: json['retryCount'] ?? 0,
      error: json['error'],
      priority: json['priority'] ?? 0,
    );
  }

  SyncTask copyWith({
    String? id,
    String? type,
    Map<String, dynamic>? data,
    DateTime? createdAt,
    DateTime? scheduledAt,
    DateTime? executedAt,
    SyncTaskStatus? status,
    int? retryCount,
    String? error,
    int? priority,
  }) {
    return SyncTask(
      id: id ?? this.id,
      type: type ?? this.type,
      data: data ?? this.data,
      createdAt: createdAt ?? this.createdAt,
      scheduledAt: scheduledAt ?? this.scheduledAt,
      executedAt: executedAt ?? this.executedAt,
      status: status ?? this.status,
      retryCount: retryCount ?? this.retryCount,
      error: error ?? this.error,
      priority: priority ?? this.priority,
    );
  }

  bool get isPending => status == SyncTaskStatus.pending;
  bool get isRunning => status == SyncTaskStatus.running;
  bool get isCompleted => status == SyncTaskStatus.completed;
  bool get isFailed => status == SyncTaskStatus.failed;
  bool get isCancelled => status == SyncTaskStatus.cancelled;
  bool get canRetry => isFailed && retryCount < 3;

  SyncTask markAsRunning() {
    return copyWith(
      status: SyncTaskStatus.running,
      executedAt: DateTime.now(),
    );
  }

  SyncTask markAsCompleted() {
    return copyWith(
      status: SyncTaskStatus.completed,
      executedAt: DateTime.now(),
      error: null,
    );
  }

  SyncTask markAsFailed(String error) {
    return copyWith(
      status: SyncTaskStatus.failed,
      executedAt: DateTime.now(),
      error: error,
      retryCount: retryCount + 1,
    );
  }

  SyncTask markAsCancelled() {
    return copyWith(
      status: SyncTaskStatus.cancelled,
      executedAt: DateTime.now(),
    );
  }

  SyncTask resetForRetry() {
    return copyWith(
      status: SyncTaskStatus.pending,
      scheduledAt: DateTime.now().add(const Duration(minutes: 5)),
      error: null,
    );
  }
}

enum SyncTaskStatus {
  pending,
  running,
  completed,
  failed,
  cancelled,
}

enum SyncTaskType {
  journalEntry,
  userPreferences,
  syncMetadata,
  deviceDiscovery,
  p2pSync,
}

class SyncTaskQueue {
  static final List<SyncTask> _tasks = [];
  
  static void addTask(SyncTask task) {
    _tasks.add(task);
    _tasks.sort((a, b) => b.priority.compareTo(a.priority));
  }
  
  static void removeTask(String taskId) {
    _tasks.removeWhere((task) => task.id == taskId);
  }
  
  static SyncTask? getNextTask() {
    try {
      return _tasks.firstWhere((task) => task.isPending);
    } catch (e) {
      return null;
    }
  }
  
  static List<SyncTask> getPendingTasks() {
    return _tasks.where((task) => task.isPending).toList();
  }
  
  static List<SyncTask> getRunningTasks() {
    return _tasks.where((task) => task.isRunning).toList();
  }
  
  static List<SyncTask> getFailedTasks() {
    return _tasks.where((task) => task.isFailed).toList();
  }
  
  static List<SyncTask> getCompletedTasks() {
    return _tasks.where((task) => task.isCompleted).toList();
  }
  
  static List<SyncTask> getTasksByType(SyncTaskType type) {
    return _tasks.where((task) => task.type == type.name).toList();
  }
  
  static void updateTask(SyncTask updatedTask) {
    final index = _tasks.indexWhere((task) => task.id == updatedTask.id);
    if (index != -1) {
      _tasks[index] = updatedTask;
    }
  }
  
  static void clearCompletedTasks() {
    _tasks.removeWhere((task) => task.isCompleted);
  }
  
  static void clearFailedTasks() {
    _tasks.removeWhere((task) => task.isFailed);
  }
  
  static void clearAllTasks() {
    _tasks.clear();
  }
  
  static int get taskCount => _tasks.length;
  static int get pendingCount => getPendingTasks().length;
  static int get runningCount => getRunningTasks().length;
  static int get failedCount => getFailedTasks().length;
  static int get completedCount => getCompletedTasks().length;
}
