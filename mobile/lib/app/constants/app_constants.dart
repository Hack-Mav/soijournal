class AppConstants {
  // App Info
  static const String appName = 'SolJournal';
  static const String appVersion = '1.0.0';
  
  // Storage Keys
  static const String masterKeyKey = 'master_key';
  static const String databaseKeyKey = 'database_key';
  static const String keySaltKey = 'key_salt';
  static const String deviceIdKey = 'device_id';
  static const String biometricEnabledKey = 'biometric_enabled';
  static const String passcodeEnabledKey = 'passcode_enabled';
  
  // Database
  static const String databaseName = 'soijournal.db';
  static const int databaseVersion = 1;
  
  // Encryption
  static const int keyLength = 32; // 256 bits
  static const int ivLength = 16; // 128 bits
  static const int saltLength = 16; // 128 bits
  
  // UI
  static const double defaultPadding = 16.0;
  static const double smallPadding = 8.0;
  static const double largePadding = 24.0;
  static const double borderRadius = 12.0;
  static const double smallBorderRadius = 8.0;
  
  // Animation
  static const Duration defaultAnimationDuration = Duration(milliseconds: 300);
  static const Duration fastAnimationDuration = Duration(milliseconds: 150);
  static const Duration slowAnimationDuration = Duration(milliseconds: 500);
  
  // Validation
  static const int minPasswordLength = 8;
  static const int maxJournalTitleLength = 100;
  static const int maxJournalContentLength = 10000;
  
  // File limits
  static const int maxFileSize = 10 * 1024 * 1024; // 10MB
  static const List<String> supportedImageFormats = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
  static const List<String> supportedAudioFormats = ['mp3', 'wav', 'm4a', 'ogg'];
  static const List<String> supportedVideoFormats = ['mp4', 'mov', 'avi', 'webm'];
  
  // Sync
  static const Duration syncInterval = Duration(minutes: 5);
  static const int maxRetries = 3;
  
  // Security
  static const int maxLoginAttempts = 5;
  static const Duration lockoutDuration = Duration(minutes: 15);
}
