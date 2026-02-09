import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:soijournal_mobile/app/navigation/platform_navigation.dart';

class PlatformOptimizations {
  static void initialize() {
    _setPreferredOrientations();
    _setSystemUIStyle();
    _setPlatformSpecificDefaults();
  }

  static void _setPreferredOrientations() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      SystemChrome.setPreferredOrientations([
        DeviceOrientation.portraitUp,
        DeviceOrientation.portraitDown,
      ]);
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      SystemChrome.setPreferredOrientations([
        DeviceOrientation.portraitUp,
        DeviceOrientation.portraitDown,
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]);
    }
  }

  static void _setSystemUIStyle() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      SystemChrome.setSystemUIOverlayStyle(
        const SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          statusBarBrightness: Brightness.dark,
          statusBarIconBrightness: Brightness.dark,
        ),
      );
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      SystemChrome.setSystemUIOverlayStyle(
        const SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          statusBarIconBrightness: Brightness.light,
          systemNavigationBarColor: Colors.transparent,
          systemNavigationBarIconBrightness: Brightness.light,
        ),
      );
    }
  }

  static void _setPlatformSpecificDefaults() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
    } else if (defaultTargetPlatform == TargetPlatform.android) {
    }
  }

  static EdgeInsets getSafeAreaPadding(BuildContext context) {
    final mediaQuery = MediaQuery.of(context);
    final padding = mediaQuery.padding;
    
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return EdgeInsets.only(
        top: padding.top,
        bottom: padding.bottom,
        left: padding.left,
        right: padding.right,
      );
    } else {
      return EdgeInsets.only(
        top: padding.top,
        bottom: padding.bottom,
      );
    }
  }

  static double getBottomSafeArea(BuildContext context) {
    final mediaQuery = MediaQuery.of(context);
    
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return mediaQuery.padding.bottom;
    }
    
    return 0;
  }

  static double getTopSafeArea(BuildContext context) {
    final mediaQuery = MediaQuery.of(context);
    return mediaQuery.padding.top;
  }

  static bool shouldUseCupertinoComponents() {
    return defaultTargetPlatform == TargetPlatform.iOS ||
           defaultTargetPlatform == TargetPlatform.macOS;
  }

  static bool shouldUseMaterialComponents() {
    return defaultTargetPlatform == TargetPlatform.android ||
           defaultTargetPlatform == TargetPlatform.windows ||
           defaultTargetPlatform == TargetPlatform.linux ||
           kIsWeb;
  }

  static double getPlatformSpacing() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return 16.0;
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      return 8.0;
    }
    return 12.0;
  }

  static double getPlatformBorderRadius() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return 12.0;
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      return 8.0;
    }
    return 10.0;
  }

  static double getPlatformButtonHeight() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return 44.0;
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      return 48.0;
    }
    return 46.0;
  }

  static Duration getPlatformAnimationDuration() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return const Duration(milliseconds: 300);
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      return const Duration(milliseconds: 200);
    }
    return const Duration(milliseconds: 250);
  }

  static Curve getPlatformAnimationCurve() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return Curves.easeInOut;
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      return Curves.fastOutSlowIn;
    }
    return Curves.easeOut;
  }

  static TextStyle getPlatformTextStyle(BuildContext context, {
    double? fontSize,
    FontWeight? fontWeight,
    Color? color,
  }) {
    final baseStyle = Theme.of(context).textTheme.bodyMedium;
    
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return baseStyle?.copyWith(
        fontSize: fontSize ?? 16.0,
        fontWeight: fontWeight ?? FontWeight.w500,
        color: color,
        letterSpacing: -0.4,
      ) ?? TextStyle(
        fontSize: fontSize ?? 16.0,
        fontWeight: fontWeight ?? FontWeight.w500,
        color: color,
        letterSpacing: -0.4,
      );
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      return baseStyle?.copyWith(
        fontSize: fontSize ?? 14.0,
        fontWeight: fontWeight ?? FontWeight.w400,
        color: color,
        letterSpacing: 0.25,
      ) ?? TextStyle(
        fontSize: fontSize ?? 14.0,
        fontWeight: fontWeight ?? FontWeight.w400,
        color: color,
        letterSpacing: 0.25,
      );
    }
    
    return baseStyle?.copyWith(
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color,
    ) ?? TextStyle(
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color,
    );
  }

  static void setStatusBarStyle({required bool isDark}) {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      SystemChrome.setSystemUIOverlayStyle(
        SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          statusBarBrightness: isDark ? Brightness.light : Brightness.dark,
          statusBarIconBrightness: isDark ? Brightness.light : Brightness.dark,
        ),
      );
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      SystemChrome.setSystemUIOverlayStyle(
        SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          statusBarIconBrightness: isDark ? Brightness.light : Brightness.dark,
          systemNavigationBarColor: Colors.transparent,
          systemNavigationBarIconBrightness: isDark ? Brightness.light : Brightness.dark,
        ),
      );
    }
  }

  static void hideStatusBar() {
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.manual, overlays: []);
  }

  static void showStatusBar() {
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.manual, overlays: SystemUiOverlay.values);
  }

  static void enableImmersiveMode() {
    SystemChrome.setEnabledSystemUIMode(
      SystemUiMode.immersive,
      overlays: [],
    );
  }

  static void disableImmersiveMode() {
    SystemChrome.setEnabledSystemUIMode(
      SystemUiMode.manual,
      overlays: SystemUiOverlay.values,
    );
  }

  static double getKeyboardHeight(BuildContext context) {
    final mediaQuery = MediaQuery.of(context);
    return mediaQuery.viewInsets.bottom;
  }

  static bool isKeyboardVisible(BuildContext context) {
    return getKeyboardHeight(context) > 0;
  }

  static Widget wrapWithPlatformSpecificBehaviors({
    required Widget child,
    bool enableEdgeToEdge = false,
    bool enableHapticFeedback = true,
  }) {
    if (defaultTargetPlatform == TargetPlatform.android && enableEdgeToEdge) {
      return AnnotatedRegion<SystemUiOverlayStyle>(
        value: const SystemUiOverlayStyle(
          systemNavigationBarColor: Colors.transparent,
          systemNavigationBarDividerColor: Colors.transparent,
        ),
        child: child,
      );
    }
    
    return child;
  }

  static void performHapticFeedback() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      HapticFeedback.lightImpact();
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      HapticFeedback.selectionClick();
    }
  }

  static void performSuccessHapticFeedback() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      HapticFeedback.mediumImpact();
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      HapticFeedback.lightImpact();
    }
  }

  static void performErrorHapticFeedback() {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      HapticFeedback.heavyImpact();
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      HapticFeedback.heavyImpact();
    }
  }

  static bool isTablet(BuildContext context) {
    final mediaQuery = MediaQuery.of(context);
    final shortestSide = mediaQuery.size.shortestSide;
    
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return shortestSide > 600;
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      return shortestSide > 600;
    }
    
    return false;
  }

  static bool isSmallPhone(BuildContext context) {
    final mediaQuery = MediaQuery.of(context);
    final shortestSide = mediaQuery.size.shortestSide;
    
    return shortestSide < 350;
  }

  static int getColumnsForScreenSize(BuildContext context) {
    final screenWidth = MediaQuery.of(context).size.width;
    
    if (isTablet(context)) {
      if (screenWidth > 1200) return 4;
      if (screenWidth > 900) return 3;
      return 2;
    } else {
      if (screenWidth > 600) return 2;
      return 1;
    }
  }

  static double getResponsiveWidth(BuildContext context, {double maxWidth = 1200}) {
    final screenWidth = MediaQuery.of(context).size.width;
    
    if (isTablet(context)) {
      return (screenWidth * 0.8).clamp(600.0, maxWidth);
    } else {
      return screenWidth;
    }
  }

  static EdgeInsets getResponsivePadding(BuildContext context) {
    final screenWidth = MediaQuery.of(context).size.width;
    
    if (isTablet(context)) {
      final horizontalPadding = (screenWidth * 0.1).clamp(16.0, 64.0);
      return EdgeInsets.symmetric(horizontal: horizontalPadding, vertical: 16.0);
    } else {
      return const EdgeInsets.all(16.0);
    }
  }
}

class PlatformOptimizedScaffold extends StatelessWidget {
  final Widget body;
  final Widget? appBar;
  final Widget? bottomNavigationBar;
  final Widget? floatingActionButton;
  final Color? backgroundColor;
  final bool extendBody;
  final bool extendBodyBehindAppBar;
  final bool resizeToAvoidBottomInset;
  final bool useSafeArea;

  const PlatformOptimizedScaffold({
    super.key,
    required this.body,
    this.appBar,
    this.bottomNavigationBar,
    this.floatingActionButton,
    this.backgroundColor,
    this.extendBody = false,
    this.extendBodyBehindAppBar = false,
    this.resizeToAvoidBottomInset = true,
    this.useSafeArea = true,
  });

  @override
  Widget build(BuildContext context) {
    Widget scaffoldBody = body;
    
    if (useSafeArea) {
      scaffoldBody = SafeArea(
        child: Padding(
          padding: PlatformOptimizations.getResponsivePadding(context),
          child: body,
        ),
      );
    }

    return PlatformOptimizations.wrapWithPlatformSpecificBehaviors(
      child: PlatformScaffold(
        body: scaffoldBody,
        appBar: appBar,
        bottomNavigationBar: bottomNavigationBar,
        floatingActionButton: floatingActionButton,
        backgroundColor: backgroundColor,
        extendBody: extendBody,
        extendBodyBehindAppBar: extendBodyBehindAppBar,
      ),
    );
  }
}

class PlatformOptimizedAppBar extends StatelessWidget {
  final String? title;
  final List<Widget>? actions;
  final Widget? leading;
  final bool automaticallyImplyLeading;
  final bool centerTitle;
  final Color? backgroundColor;

  const PlatformOptimizedAppBar({
    super.key,
    this.title,
    this.actions,
    this.leading,
    this.automaticallyImplyLeading = true,
    this.centerTitle = true,
    this.backgroundColor,
  });

  @override
  Widget build(BuildContext context) {
    return PlatformAppBar(
      title: title,
      actions: actions,
      leading: leading,
      automaticallyImplyLeading: automaticallyImplyLeading,
      centerTitle: centerTitle,
      backgroundColor: backgroundColor,
    );
  }
}

class PlatformOptimizedButton extends StatelessWidget {
  final String text;
  final VoidCallback? onPressed;
  final PlatformButtonType type;
  final bool isLoading;
  final Widget? icon;
  final bool fullWidth;

  const PlatformOptimizedButton({
    super.key,
    required this.text,
    this.onPressed,
    this.type = PlatformButtonType.primary,
    this.isLoading = false,
    this.icon,
    this.fullWidth = false,
  });

  @override
  Widget build(BuildContext context) {
    final button = PlatformButton(
      text: text,
      onPressed: onPressed,
      type: type,
      isLoading: isLoading,
      icon: icon,
    );

    if (fullWidth) {
      return SizedBox(
        width: double.infinity,
        child: button,
      );
    }

    return button;
  }
}
