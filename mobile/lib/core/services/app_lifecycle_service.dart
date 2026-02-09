import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:path_provider/path_provider.dart';
import 'dart:io';

class AppLifecycleService extends WidgetsBindingObserver {
  static final AppLifecycleService _instance = AppLifecycleService._internal();
  factory AppLifecycleService() => _instance;

  AppLifecycleService._internal();
  static const FlutterSecureStorage _secureStorage = FlutterSecureStorage();
  static const String _appStateKey = 'app_state';
  static const String _userSessionKey = 'user_session';
  static const String _lastActiveKey = 'last_active_time';
  
  final StreamController<AppLifecycleState> _lifecycleController = 
      StreamController<AppLifecycleState>.broadcast();
  final StreamController<AppState> _appStateController = 
      StreamController<AppState>.broadcast();
  
  Stream<AppLifecycleState> get lifecycleEvents => _lifecycleController.stream;
  Stream<AppState> get appStateChanges => _appStateController.stream;
  
  AppState _appState = AppState.initializing;
  Timer? _inactivityTimer;
  Timer? _autoSaveTimer;
  bool _isInitialized = false;

  Future<void> initialize() async {
    if (_isInitialized) return;

    WidgetsBinding.instance.addObserver(this);
    
    await _loadAppState();
    await _restoreLastSession();
    _startInactivityTimer();
    _startAutoSaveTimer();
    
    _isInitialized = true;
    _appState = AppState.ready;
    _appStateController.add(_appState);
    
    debugPrint('App lifecycle service initialized');
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    super.didChangeAppLifecycleState(state);
    
    _lifecycleController.add(state);
    
    switch (state) {
      case AppLifecycleState.resumed:
        _handleAppResumed();
        break;
      case AppLifecycleState.inactive:
        _handleAppInactive();
        break;
      case AppLifecycleState.paused:
        _handleAppPaused();
        break;
      case AppLifecycleState.detached:
        _handleAppDetached();
        break;
      case AppLifecycleState.hidden:
        _handleAppHidden();
        break;
    }
    
    debugPrint('App lifecycle state changed to: $state');
  }

  void _handleAppResumed() {
    _appState = AppState.active;
    _appStateController.add(_appState);
    
    _startInactivityTimer();
    _startAutoSaveTimer();
    
    _updateLastActiveTime();
    _checkForAutoSync();
  }

  void _handleAppInactive() {
    _appState = AppState.inactive;
    _appStateController.add(_appState);
    
    _cancelInactivityTimer();
    _cancelAutoSaveTimer();
  }

  void _handleAppPaused() {
    _appState = AppState.paused;
    _appStateController.add(_appState);
    
    _cancelInactivityTimer();
    _cancelAutoSaveTimer();
    
    _saveAppState();
    _performBackgroundTasks();
  }

  void _handleAppDetached() {
    _appState = AppState.detached;
    _appStateController.add(_appState);
    
    _cancelInactivityTimer();
    _cancelAutoSaveTimer();
    
    _saveAppState();
    _cleanupResources();
  }

  void _handleAppHidden() {
    _appState = AppState.hidden;
    _appStateController.add(_appState);
    
    _cancelInactivityTimer();
    _cancelAutoSaveTimer();
  }

  Future<void> _loadAppState() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final appStateJson = prefs.getString(_appStateKey);
      
      if (appStateJson != null) {
        final appStateData = jsonDecode(appStateJson);
        _appState = AppState.values.firstWhere(
          (state) => state.toString() == appStateData['state'],
          orElse: () => AppState.ready,
        );
        
        final lastActiveTime = DateTime.tryParse(appStateData['lastActiveTime'] ?? '');
        if (lastActiveTime != null) {
          await _secureStorage.write(
            key: _lastActiveKey,
            value: lastActiveTime.toIso8601String(),
          );
        }
      }
    } catch (e) {
      debugPrint('Failed to load app state: $e');
    }
  }

  Future<void> _saveAppState() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final appStateData = {
        'state': _appState.toString(),
        'lastActiveTime': DateTime.now().toIso8601String(),
        'version': await _getAppVersion(),
      };
      
      await prefs.setString(_appStateKey, jsonEncode(appStateData));
      await _updateLastActiveTime();
      
      debugPrint('App state saved');
    } catch (e) {
      debugPrint('Failed to save app state: $e');
    }
  }

  Future<void> _restoreLastSession() async {
    try {
      final sessionData = await _secureStorage.read(key: _userSessionKey);
      
      if (sessionData != null) {
        final session = jsonDecode(sessionData);
        final lastActiveTime = DateTime.tryParse(session['lastActiveTime'] ?? '');
        
        if (lastActiveTime != null) {
          final timeSinceLastActive = DateTime.now().difference(lastActiveTime);
          
          if (timeSinceLastActive.inDays > 7) {
            await _clearExpiredSession();
          } else {
            await _restoreUserPreferences(session['preferences'] ?? {});
          }
        }
      }
    } catch (e) {
      debugPrint('Failed to restore last session: $e');
    }
  }

  Future<void> _clearExpiredSession() async {
    try {
      await _secureStorage.delete(key: _userSessionKey);
      await _clearTempFiles();
      debugPrint('Expired session cleared');
    } catch (e) {
      debugPrint('Failed to clear expired session: $e');
    }
  }

  Future<void> _restoreUserPreferences(Map<String, dynamic> preferences) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      
      for (final entry in preferences.entries) {
        if (entry.value is String) {
          await prefs.setString(entry.key, entry.value);
        } else if (entry.value is int) {
          await prefs.setInt(entry.key, entry.value);
        } else if (entry.value is double) {
          await prefs.setDouble(entry.key, entry.value);
        } else if (entry.value is bool) {
          await prefs.setBool(entry.key, entry.value);
        } else if (entry.value is List<String>) {
          await prefs.setStringList(entry.key, entry.value);
        }
      }
      
      debugPrint('User preferences restored');
    } catch (e) {
      debugPrint('Failed to restore user preferences: $e');
    }
  }

  void _startInactivityTimer() {
    _cancelInactivityTimer();
    
    _inactivityTimer = Timer.periodic(const Duration(minutes: 5), (timer) {
      _checkInactivity();
    });
  }

  void _cancelInactivityTimer() {
    _inactivityTimer?.cancel();
    _inactivityTimer = null;
  }

  void _startAutoSaveTimer() {
    _cancelAutoSaveTimer();
    
    _autoSaveTimer = Timer.periodic(const Duration(minutes: 2), (timer) {
      _performAutoSave();
    });
  }

  void _cancelAutoSaveTimer() {
    _autoSaveTimer?.cancel();
    _autoSaveTimer = null;
  }

  Future<void> _checkInactivity() async {
    try {
      final lastActiveStr = await _secureStorage.read(key: _lastActiveKey);
      if (lastActiveStr == null) return;
      
      final lastActive = DateTime.parse(lastActiveStr);
      final inactiveDuration = DateTime.now().difference(lastActive);
      
      if (inactiveDuration.inMinutes >= 30) {
        await _handleLongInactivity();
      }
    } catch (e) {
      debugPrint('Failed to check inactivity: $e');
    }
  }

  Future<void> _handleLongInactivity() async {
    debugPrint('Long inactivity detected, performing cleanup');
    
    await _saveAppState();
    await _performBackgroundSync();
    await _clearTempFiles();
  }

  Future<void> _performAutoSave() async {
    try {
      debugPrint('Performing auto save');
      
      await _saveAppState();
      
    } catch (e) {
      debugPrint('Auto save failed: $e');
    }
  }

  Future<void> _performBackgroundTasks() async {
    try {
      debugPrint('Performing background tasks');
      
      await _performBackgroundSync();
      await _cleanupTempFiles();
      await _optimizeDatabase();
      
    } catch (e) {
      debugPrint('Background tasks failed: $e');
    }
  }

  Future<void> _performBackgroundSync() async {
    try {
    } catch (e) {
      debugPrint('Background sync failed: $e');
    }
  }

  Future<void> _cleanupTempFiles() async {
    try {
      final tempDir = await getTemporaryDirectory();
      final tempFiles = tempDir.listSync();
      
      for (final file in tempFiles) {
        if (file is File) {
          final stat = await file.stat();
          final age = DateTime.now().difference(stat.modified);
          
          if (age.inDays > 1) {
            await file.delete();
          }
        }
      }
    } catch (e) {
      debugPrint('Failed to cleanup temp files: $e');
    }
  }

  Future<void> _clearTempFiles() async {
    try {
      final tempDir = await getTemporaryDirectory();
      final tempFiles = tempDir.listSync();
      
      for (final file in tempFiles) {
        if (file is File) {
          await file.delete();
        }
      }
    } catch (e) {
      debugPrint('Failed to clear temp files: $e');
    }
  }

  Future<void> _optimizeDatabase() async {
    try {
    } catch (e) {
      debugPrint('Database optimization failed: $e');
    }
  }

  Future<void> _updateLastActiveTime() async {
    try {
      await _secureStorage.write(
        key: _lastActiveKey,
        value: DateTime.now().toIso8601String(),
      );
    } catch (e) {
      debugPrint('Failed to update last active time: $e');
    }
  }

  Future<void> _checkForAutoSync() async {
    try {
    } catch (e) {
      debugPrint('Auto sync check failed: $e');
    }
  }

  Future<String> _getAppVersion() async {
    return '1.0.0';
  }

  Future<void> _cleanupResources() async {
    try {
      _cancelInactivityTimer();
      _cancelAutoSaveTimer();
      
      await _saveAppState();
      await _cleanupTempFiles();
      
      debugPrint('Resources cleaned up');
    } catch (e) {
      debugPrint('Resource cleanup failed: $e');
    }
  }

  Future<void> forceSaveState() async {
    await _saveAppState();
  }

  Future<void> clearAllData() async {
    try {
      await _secureStorage.deleteAll();
      final prefs = await SharedPreferences.getInstance();
      await prefs.clear();
      
      await _clearTempFiles();
      
      debugPrint('All app data cleared');
    } catch (e) {
      debugPrint('Failed to clear all data: $e');
    }
  }

  AppState get currentState => _appState;
  bool get isInitialized => _isInitialized;
  bool get isActive => _appState == AppState.active;
  bool get isPaused => _appState == AppState.paused;
  bool get isInactive => _appState == AppState.inactive;

  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    
    _cancelInactivityTimer();
    _cancelAutoSaveTimer();
    
    _lifecycleController.close();
    _appStateController.close();
    
    debugPrint('App lifecycle service disposed');
  }
}

enum AppState {
  initializing,
  ready,
  active,
  inactive,
  paused,
  hidden,
  detached,
}

class AppLifecycleManager extends StatefulWidget {
  final Widget child;

  const AppLifecycleManager({super.key, required this.child});

  @override
  State<AppLifecycleManager> createState() => _AppLifecycleManagerState();
}

class _AppLifecycleManagerState extends State<AppLifecycleManager> {
  final AppLifecycleService _lifecycleService = AppLifecycleService();

  @override
  void initState() {
    super.initState();
    _lifecycleService.initialize();
  }

  @override
  void dispose() {
    _lifecycleService.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return widget.child;
  }
}
