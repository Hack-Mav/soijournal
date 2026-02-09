import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:soijournal_mobile/core/providers/mood_provider.dart';

class MoodScreen extends ConsumerStatefulWidget {
  const MoodScreen({super.key});

  @override
  ConsumerState<MoodScreen> createState() => _MoodScreenState();
}

class _MoodScreenState extends ConsumerState<MoodScreen> {
  final List<Map<String, dynamic>> moods = [
    {'emoji': '😊', 'name': 'Happy', 'color': Colors.yellow},
    {'emoji': '😢', 'name': 'Sad', 'color': Colors.blue},
    {'emoji': '😰', 'name': 'Anxious', 'color': Colors.orange},
    {'emoji': '😌', 'name': 'Calm', 'color': Colors.green},
    {'emoji': '🤗', 'name': 'Excited', 'color': Colors.pink},
    {'emoji': '😠', 'name': 'Angry', 'color': Colors.red},
    {'emoji': '😐', 'name': 'Neutral', 'color': Colors.grey},
  ];

  String? _selectedMood;

  int _moodScore(String mood) {
    switch (mood) {
      case 'Sad':
        return 1;
      case 'Angry':
        return 2;
      case 'Anxious':
        return 3;
      case 'Neutral':
        return 4;
      case 'Calm':
        return 5;
      case 'Happy':
        return 6;
      case 'Excited':
        return 7;
      default:
        return 4;
    }
  }

  String _scoreLabel(int score) {
    switch (score) {
      case 1:
        return 'Sad';
      case 2:
        return 'Angry';
      case 3:
        return 'Anxious';
      case 4:
        return 'Neutral';
      case 5:
        return 'Calm';
      case 6:
        return 'Happy';
      case 7:
        return 'Excited';
      default:
        return 'Neutral';
    }
  }

  String? _emojiForMood(String mood) {
    for (final m in moods) {
      if (m['name'] == mood) return m['emoji'] as String;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Mood'),
      ),
      body: DefaultTabController(
        length: 3,
        child: Column(
          children: [
            const TabBar(
              tabs: [
                Tab(text: 'Check-in'),
                Tab(text: 'History'),
                Tab(text: 'Trends'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  _buildCheckInTab(context),
                  _buildHistoryTab(context),
                  _buildTrendsTab(context),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildCheckInTab(BuildContext context) {
    final todayMoodAsync = ref.watch(dailyMoodProvider);

    return todayMoodAsync.when(
      data: (todaysMood) {
        final todaysMoodValue = todaysMood?.mood;
        final emoji = todaysMoodValue == null ? null : _emojiForMood(todaysMoodValue);

        return Padding(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            children: [
              if (todaysMoodValue != null) ...[
                Card(
                  child: ListTile(
                    leading: Text(
                      emoji ?? '🙂',
                      style: const TextStyle(fontSize: 28),
                    ),
                    title: const Text("Today's mood"),
                    subtitle: Text(todaysMoodValue),
                    trailing: Text(
                      todaysMood!.date,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
              ],
              Text(
                todaysMoodValue == null ? 'How are you feeling today?' : 'Update your mood',
                style: Theme.of(context).textTheme.titleLarge,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 16),
              Expanded(
                child: GridView.builder(
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    childAspectRatio: 1.5,
                    crossAxisSpacing: 16,
                    mainAxisSpacing: 16,
                  ),
                  itemCount: moods.length,
                  itemBuilder: (context, index) {
                    final mood = moods[index];
                    final name = mood['name'] as String;
                    final isSelected = _selectedMood == name;

                    return GestureDetector(
                      onTap: () {
                        setState(() {
                          _selectedMood = name;
                        });
                      },
                      child: Container(
                        decoration: BoxDecoration(
                          color: isSelected
                              ? mood['color'] as Color
                              : (mood['color'] as Color).withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: isSelected
                                ? mood['color'] as Color
                                : Colors.grey.withValues(alpha: 0.3),
                            width: 2,
                          ),
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              mood['emoji'] as String,
                              style: const TextStyle(fontSize: 48),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              name,
                              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                                fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
                                color: isSelected ? Colors.white : null,
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: _selectedMood != null
                      ? () async {
                          await ref.read(dailyMoodProvider.notifier).setTodaysMood(_selectedMood!);
                          await ref.read(moodEntriesProvider.notifier).refresh();
                          if (mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Mood saved')),
                            );
                          }
                        }
                      : null,
                  child: const Text('Save Mood'),
                ),
              ),
            ],
          ),
        );
      },
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, _) => Center(child: Text('Failed to load today\'s mood: $error')),
    );
  }

  Widget _buildHistoryTab(BuildContext context) {
    final moodsAsync = ref.watch(moodEntriesProvider);

    return moodsAsync.when(
      data: (moodsList) {
        if (moodsList.isEmpty) {
          return const Center(child: Text('No mood check-ins yet'));
        }

        return RefreshIndicator(
          onRefresh: () => ref.read(moodEntriesProvider.notifier).refresh(),
          child: ListView.separated(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(12),
            itemCount: moodsList.length,
            separatorBuilder: (_, __) => const Divider(height: 1),
            itemBuilder: (context, index) {
              final item = moodsList[index];
              final emoji = _emojiForMood(item.mood) ?? '🙂';
              return ListTile(
                leading: Text(emoji, style: const TextStyle(fontSize: 24)),
                title: Text(item.mood),
                subtitle: Text(item.date),
              );
            },
          ),
        );
      },
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, _) => Center(child: Text('Failed to load mood history: $error')),
    );
  }

  Widget _buildTrendsTab(BuildContext context) {
    final moodsAsync = ref.watch(moodEntriesProvider);

    return moodsAsync.when(
      data: (moodsList) {
        if (moodsList.length < 2) {
          return const Center(child: Text('Add a few check-ins to see trends'));
        }

        final sorted = [...moodsList]..sort((a, b) => a.date.compareTo(b.date));
        final last = sorted.length > 30 ? sorted.sublist(sorted.length - 30) : sorted;
        final points = last.map((e) => _moodScore(e.mood)).toList(growable: false);
        final labels = last.map((e) => e.date.substring(5)).toList(growable: false);

        return Padding(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            children: [
              Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  'Last ${last.length} days',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              const SizedBox(height: 12),
              SizedBox(
                height: 220,
                width: double.infinity,
                child: CustomPaint(
                  painter: _MoodTrendPainter(
                    points: points,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                ),
              ),
              const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(labels.first, style: Theme.of(context).textTheme.bodySmall),
                  Text(labels.last, style: Theme.of(context).textTheme.bodySmall),
                ],
              ),
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(12.0),
                  child: Row(
                    children: [
                      Expanded(child: Text('Latest: ${last.last.mood}')),
                      Text('Avg: ${_scoreLabel(_average(points))}'),
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      },
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, _) => Center(child: Text('Failed to load trends: $error')),
    );
  }

  int _average(List<int> values) {
    if (values.isEmpty) return 4;
    final sum = values.fold<int>(0, (a, b) => a + b);
    return (sum / values.length).round().clamp(1, 7);
  }
}

class _MoodTrendPainter extends CustomPainter {
  final List<int> points;
  final Color color;

  _MoodTrendPainter({
    required this.points,
    required this.color,
  });

  @override
  void paint(Canvas canvas, Size size) {
    if (points.length < 2) return;

    final paintLine = Paint()
      ..color = color
      ..strokeWidth = 3
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;

    final paintGrid = Paint()
      ..color = Colors.grey.withValues(alpha: 0.25)
      ..strokeWidth = 1;

    final padding = 12.0;
    final chartWidth = size.width - padding * 2;
    final chartHeight = size.height - padding * 2;

    for (int i = 0; i < 7; i++) {
      final y = padding + (chartHeight * (i / 6));
      canvas.drawLine(Offset(padding, y), Offset(padding + chartWidth, y), paintGrid);
    }

    final path = Path();

    Offset pointOffset(int index) {
      final x = padding + chartWidth * (index / (points.length - 1));
      final normalized = ((points[index] - 1) / 6).clamp(0.0, 1.0);
      final y = padding + chartHeight * (1.0 - normalized);
      return Offset(x, y);
    }

    path.moveTo(pointOffset(0).dx, pointOffset(0).dy);
    for (int i = 1; i < points.length; i++) {
      final p = pointOffset(i);
      path.lineTo(p.dx, p.dy);
    }

    canvas.drawPath(path, paintLine);

    final dotPaint = Paint()..color = color;
    for (int i = 0; i < points.length; i++) {
      final p = pointOffset(i);
      canvas.drawCircle(p, 3, dotPaint);
    }
  }

  @override
  bool shouldRepaint(covariant _MoodTrendPainter oldDelegate) {
    return oldDelegate.points != points || oldDelegate.color != color;
  }
}
