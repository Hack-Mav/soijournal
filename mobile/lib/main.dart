import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:soijournal_mobile/app/app.dart';
import 'package:soijournal_mobile/core/services/encryption_service.dart';
import 'package:soijournal_mobile/core/services/database_service.dart';
import 'package:soijournal_mobile/core/services/auth_service.dart';
import 'package:soijournal_mobile/core/services/app_lifecycle_service.dart';
import 'package:soijournal_mobile/core/services/background_sync_service.dart';
import 'package:soijournal_mobile/presentation/screens/auth_wrapper.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  
  // Initialize platform optimizations
  PlatformOptimizations.initialize();
  
  // Initialize core services
  await EncryptionService.initialize();
  await DatabaseService.initialize();
  await AuthService.initialize();
  await BackgroundSyncService.initialize();

  runApp(
    ProviderScope(
      child: AppLifecycleManager(
        child: const SolJournalApp(),
      ),
    ),
  );
}

class SolJournalApp extends ConsumerWidget {
  const SolJournalApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final themeMode = ref.watch(themeModeProvider);
    final locale = ref.watch(localeProvider);

    return MaterialApp(
      title: 'SolJournal',
      debugShowCheckedModeBanner: false,
      
      // Localization
      locale: locale,
      supportedLocales: const [
        Locale('en', 'US'),
        Locale('es', 'ES'),
        Locale('fr', 'FR'),
        Locale('de', 'DE'),
        Locale('ja', 'JP'),
      ],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        AppLocalizations.delegate,
      ],

      // Theme
      theme: AppTheme.light,
      darkTheme: AppTheme.dark,
      themeMode: themeMode,

      // Home
      home: const AuthWrapper(),

      // Navigation
      routes: AppRoutes.routes,
      onGenerateRoute: AppRoutes.onGenerateRoute,
    );
  }
}
