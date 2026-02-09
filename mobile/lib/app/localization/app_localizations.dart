import 'package:flutter/material.dart';

class AppLocalizations {
  static const LocalizationsDelegate<AppLocalizations> delegate = _AppLocalizationsDelegate();

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const List<Locale> supportedLocales = [
    Locale('en', 'US'),
    Locale('es', 'ES'),
    Locale('fr', 'FR'),
    Locale('de', 'DE'),
    Locale('ja', 'JP'),
  ];

  // General
  String get appName => 'SolJournal';
  String get ok => 'OK';
  String get cancel => 'Cancel';
  String get save => 'Save';
  String get delete => 'Delete';
  String get edit => 'Edit';
  String get back => 'Back';
  String get next => 'Next';
  String get done => 'Done';

  // Authentication
  String get welcome => 'Welcome to SolJournal';
  String get signIn => 'Sign In';
  String get signUp => 'Sign Up';
  String get password => 'Password';
  String get confirmPassword => 'Confirm Password';
  String get forgotPassword => 'Forgot Password?';
  String get createAccount => 'Create Account';
  String get alreadyHaveAccount => 'Already have an account?';

  // Journal
  String get newEntry => 'New Entry';
  String get journalTitle => 'Journal Title';
  String get writeYourThoughts => 'Write your thoughts...';
  String get addMood => 'Add Mood';
  String get addTags => 'Add Tags';
  String get saveEntry => 'Save Entry';
  String get deleteEntry => 'Delete Entry';

  // Mood
  String get howAreYouFeeling => 'How are you feeling?';
  String get selectMood => 'Select Mood';
  String get happy => 'Happy';
  String get sad => 'Sad';
  String get anxious => 'Anxious';
  String get calm => 'Calm';
  String get excited => 'Excited';
  String get angry => 'Angry';
  String get neutral => 'Neutral';

  // Settings
  String get settings => 'Settings';
  String get theme => 'Theme';
  String get language => 'Language';
  String get notifications => 'Notifications';
  String get privacy => 'Privacy';
  String get about => 'About';
  String get version => 'Version';
}

class _AppLocalizationsDelegate extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  bool isSupported(Locale locale) {
    return AppLocalizations.supportedLocales
        .any((supportedLocale) => supportedLocale.languageCode == locale.languageCode);
  }

  @override
  Future<AppLocalizations> load(Locale locale) async {
    return AppLocalizations();
  }

  @override
  bool shouldReload(LocalizationsDelegate<AppLocalizations> old) => false;
}
