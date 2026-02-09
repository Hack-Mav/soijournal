import 'package:flutter/material.dart';

import 'package:soijournal_mobile/presentation/screens/auth/auth_screen.dart';
import 'package:soijournal_mobile/presentation/screens/home/home_screen.dart';
import 'package:soijournal_mobile/presentation/screens/home/editor_screen.dart';
import 'package:soijournal_mobile/presentation/screens/home/mood_screen.dart';
import 'package:soijournal_mobile/presentation/screens/home/settings_screen.dart';
import 'package:soijournal_mobile/presentation/screens/home/timeline_screen.dart';

class AppRoutes {
  static const String auth = '/auth';
  static const String home = '/home';
  static const String editor = '/editor';
  static const String mood = '/mood';
  static const String settings = '/settings';
  static const String timeline = '/timeline';

  static Map<String, WidgetBuilder> get routes => {
    auth: (context) => const AuthScreen(),
    home: (context) => const HomeScreen(),
    editor: (context) => const EditorScreen(),
    mood: (context) => const MoodScreen(),
    settings: (context) => const SettingsScreen(),
    timeline: (context) => const TimelineScreen(),
  };

  static Route<dynamic>? onGenerateRoute(RouteSettings settings) {
    switch (settings.name) {
      case '/auth':
        return MaterialPageRoute(builder: (context) => routes[auth]!(context));
      case '/home':
        return MaterialPageRoute(builder: (context) => routes[home]!(context));
      case '/editor':
        return MaterialPageRoute(builder: (context) => routes[editor]!(context));
      case '/mood':
        return MaterialPageRoute(builder: (context) => routes[mood]!(context));
      case '/settings':
        return MaterialPageRoute(builder: (context) => routes[settings]!(context));
      case '/timeline':
        return MaterialPageRoute(builder: (context) => routes[timeline]!(context));
      default:
        return MaterialPageRoute(
          builder: (context) => const Scaffold(
            body: Center(
              child: Text('Route not found'),
            ),
          ),
        );
    }
  }
}
