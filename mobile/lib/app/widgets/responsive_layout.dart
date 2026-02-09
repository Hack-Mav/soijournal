import 'package:flutter/material.dart';

class ResponsiveLayout extends StatelessWidget {
  final Widget mobile;
  final Widget? tablet;
  final Widget? desktop;

  const ResponsiveLayout({
    super.key,
    required this.mobile,
    this.tablet,
    this.desktop,
  });

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth >= 1200 && desktop != null) {
          return desktop!;
        } else if (constraints.maxWidth >= 800 && tablet != null) {
          return tablet!;
        } else {
          return mobile;
        }
      },
    );
  }
}

class ResponsiveBuilder extends StatelessWidget {
  final Widget Function(BuildContext context, ScreenSize screenSize) builder;

  const ResponsiveBuilder({super.key, required this.builder});

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final screenSize = _getScreenSize(constraints.maxWidth);
        return builder(context, screenSize);
      },
    );
  }

  ScreenSize _getScreenSize(double width) {
    if (width >= 1200) return ScreenSize.desktop;
    if (width >= 800) return ScreenSize.tablet;
    return ScreenSize.mobile;
  }
}

enum ScreenSize { mobile, tablet, desktop }

class ResponsiveValue<T> {
  final T mobile;
  final T? tablet;
  final T? desktop;

  const ResponsiveValue({
    required this.mobile,
    this.tablet,
    this.desktop,
  });

  T getValue(ScreenSize screenSize) {
    switch (screenSize) {
      case ScreenSize.desktop:
        return desktop ?? tablet ?? mobile;
      case ScreenSize.tablet:
        return tablet ?? mobile;
      case ScreenSize.mobile:
        return mobile;
    }
  }
}

class ResponsivePadding extends StatelessWidget {
  final Widget child;
  final ResponsiveValue<EdgeInsets> padding;

  const ResponsivePadding({
    super.key,
    required this.child,
    required this.padding,
  });

  @override
  Widget build(BuildContext context) {
    return ResponsiveBuilder(
      builder: (context, screenSize) {
        return Padding(
          padding: padding.getValue(screenSize),
          child: child,
        );
      },
    );
  }
}

class ResponsiveMargin extends StatelessWidget {
  final Widget child;
  final ResponsiveValue<EdgeInsets> margin;

  const ResponsiveMargin({
    super.key,
    required this.child,
    required this.margin,
  });

  @override
  Widget build(BuildContext context) {
    return ResponsiveBuilder(
      builder: (context, screenSize) {
        return Container(
          margin: margin.getValue(screenSize),
          child: child,
        );
      },
    );
  }
}

class ResponsiveGrid extends StatelessWidget {
  final List<Widget> children;
  final ResponsiveValue<int> crossAxisCount;
  final double childAspectRatio;
  final double crossAxisSpacing;
  final double mainAxisSpacing;

  const ResponsiveGrid({
    super.key,
    required this.children,
    required this.crossAxisCount,
    this.childAspectRatio = 1.0,
    this.crossAxisSpacing = 8.0,
    this.mainAxisSpacing = 8.0,
  });

  @override
  Widget build(BuildContext context) {
    return ResponsiveBuilder(
      builder: (context, screenSize) {
        return GridView.count(
          crossAxisCount: crossAxisCount.getValue(screenSize),
          childAspectRatio: childAspectRatio,
          crossAxisSpacing: crossAxisSpacing,
          mainAxisSpacing: mainAxisSpacing,
          children: children,
        );
      },
    );
  }
}

class ResponsiveColumn extends StatelessWidget {
  final List<Widget> children;
  final ResponsiveValue<CrossAxisAlignment> crossAxisAlignment;
  final ResponsiveValue<MainAxisAlignment> mainAxisAlignment;
  final ResponsiveValue<double> spacing;

  const ResponsiveColumn({
    super.key,
    required this.children,
    this.crossAxisAlignment = const ResponsiveValue(
      mobile: CrossAxisAlignment.start,
    ),
    this.mainAxisAlignment = const ResponsiveValue(
      mobile: MainAxisAlignment.start,
    ),
    this.spacing = const ResponsiveValue(mobile: 8.0),
  });

  @override
  Widget build(BuildContext context) {
    return ResponsiveBuilder(
      builder: (context, screenSize) {
        return Column(
          crossAxisAlignment: crossAxisAlignment.getValue(screenSize),
          mainAxisAlignment: mainAxisAlignment.getValue(screenSize),
          children: _addSpacing(children, spacing.getValue(screenSize)),
        );
      },
    );
  }

  List<Widget> _addSpacing(List<Widget> children, double spacing) {
    if (children.isEmpty) return children;
    
    final List<Widget> spacedChildren = [];
    for (int i = 0; i < children.length; i++) {
      spacedChildren.add(children[i]);
      if (i < children.length - 1) {
        spacedChildren.add(SizedBox(height: spacing));
      }
    }
    return spacedChildren;
  }
}

class ResponsiveRow extends StatelessWidget {
  final List<Widget> children;
  final ResponsiveValue<CrossAxisAlignment> crossAxisAlignment;
  final ResponsiveValue<MainAxisAlignment> mainAxisAlignment;
  final ResponsiveValue<double> spacing;

  const ResponsiveRow({
    super.key,
    required this.children,
    this.crossAxisAlignment = const ResponsiveValue(
      mobile: CrossAxisAlignment.start,
    ),
    this.mainAxisAlignment = const ResponsiveValue(
      mobile: MainAxisAlignment.start,
    ),
    this.spacing = const ResponsiveValue(mobile: 8.0),
  });

  @override
  Widget build(BuildContext context) {
    return ResponsiveBuilder(
      builder: (context, screenSize) {
        return Row(
          crossAxisAlignment: crossAxisAlignment.getValue(screenSize),
          mainAxisAlignment: mainAxisAlignment.getValue(screenSize),
          children: _addSpacing(children, spacing.getValue(screenSize)),
        );
      },
    );
  }

  List<Widget> _addSpacing(List<Widget> children, double spacing) {
    if (children.isEmpty) return children;
    
    final List<Widget> spacedChildren = [];
    for (int i = 0; i < children.length; i++) {
      spacedChildren.add(children[i]);
      if (i < children.length - 1) {
        spacedChildren.add(SizedBox(width: spacing));
      }
    }
    return spacedChildren;
  }
}

class ResponsiveText extends StatelessWidget {
  final String text;
  final ResponsiveValue<TextStyle>? style;
  final TextAlign? textAlign;
  final int? maxLines;
  final TextOverflow? overflow;

  const ResponsiveText(
    this.text, {
    super.key,
    this.style,
    this.textAlign,
    this.maxLines,
    this.overflow,
  });

  @override
  Widget build(BuildContext context) {
    return ResponsiveBuilder(
      builder: (context, screenSize) {
        return Text(
          text,
          style: style?.getValue(screenSize),
          textAlign: textAlign,
          maxLines: maxLines,
          overflow: overflow,
        );
      },
    );
  }
}

class ResponsiveSizedBox extends StatelessWidget {
  final Widget child;
  final ResponsiveValue<double>? width;
  final ResponsiveValue<double>? height;

  const ResponsiveSizedBox({
    super.key,
    required this.child,
    this.width,
    this.height,
  });

  @override
  Widget build(BuildContext context) {
    return ResponsiveBuilder(
      builder: (context, screenSize) {
        return SizedBox(
          width: width?.getValue(screenSize),
          height: height?.getValue(screenSize),
          child: child,
        );
      },
    );
  }
}

class ResponsiveContainer extends StatelessWidget {
  final Widget child;
  final ResponsiveValue<double>? width;
  final ResponsiveValue<double>? height;
  final ResponsiveValue<EdgeInsets>? padding;
  final ResponsiveValue<EdgeInsets>? margin;

  const ResponsiveContainer({
    super.key,
    required this.child,
    this.width,
    this.height,
    this.padding,
    this.margin,
  });

  @override
  Widget build(BuildContext context) {
    return ResponsiveBuilder(
      builder: (context, screenSize) {
        return Container(
          width: width?.getValue(screenSize),
          height: height?.getValue(screenSize),
          padding: padding?.getValue(screenSize),
          margin: margin?.getValue(screenSize),
          child: child,
        );
      },
    );
  }
}
