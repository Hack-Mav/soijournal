import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:soijournal_mobile/core/models/mood_entry.dart';
import 'package:soijournal_mobile/core/services/database_service.dart';
import 'package:uuid/uuid.dart';

class MoodStats {
  final int totalMoodEntries;
  final Map<String, int> moodCounts;
  final String? mostCommonMood;
  final List<String> recentMoods;

  const MoodStats({
    required this.totalMoodEntries,
    required this.moodCounts,
    required this.mostCommonMood,
    required this.recentMoods,
  });

  static MoodStats fromMoodList(List<MoodEntry> moods) {
    final moodCounts = <String, int>{};
    final recentMoods = <String>[];
    
    // Count mood occurrences
    for (final mood in moods) {
      moodCounts[mood.mood] = (moodCounts[mood.mood] ?? 0) + 1;
    }
    
    // Get recent moods (last 7 days)
    final sevenDaysAgo = DateTime.now().subtract(const Duration(days: 7));
    for (final mood in moods) {
      final moodDate = mood.createdAt; // createdAt is already a DateTime
      if (moodDate.isAfter(sevenDaysAgo)) {
        recentMoods.add(mood.mood);
      }
    }
    
    // Find most common mood
    String? mostCommonMood;
    int maxCount = 0;
    for (final entry in moodCounts.entries) {
      if (entry.value > maxCount) {
        maxCount = entry.value;
        mostCommonMood = entry.key;
      }
    }
    
    return MoodStats(
      totalMoodEntries: moods.length,
      moodCounts: moodCounts,
      mostCommonMood: mostCommonMood,
      recentMoods: recentMoods,
    );
  }
}

// Mood entries provider
final moodEntriesProvider = StateNotifierProvider<MoodEntriesNotifier, AsyncValue<List<MoodEntry>>>((ref) {
  return MoodEntriesNotifier();
});

class MoodEntriesNotifier extends StateNotifier<AsyncValue<List<MoodEntry>>> {
  MoodEntriesNotifier() : super(const AsyncValue.loading()) {
    _loadMoods();
  }

  Future<void> _loadMoods() async {
    state = const AsyncValue.loading();
    try {
      final moods = await DatabaseService.getAllMoods();
      state = AsyncValue.data(moods);
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> refresh() async {
    await _loadMoods();
  }

  Future<void> addMoodEntry(MoodEntry mood) async {
    try {
      await DatabaseService.createMoodEntry(mood);
      await _loadMoods();
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<MoodEntry?> getMoodByDate(String date) async {
    try {
      return await DatabaseService.getMoodByDate(date);
    } catch (error) {
      return null;
    }
  }
}

// Current mood provider
final currentMoodProvider = StateProvider<String?>((ref) => null);

// Mood statistics provider
final moodStatsProvider = Provider<AsyncValue<MoodStats>>((ref) {
  final moodsAsync = ref.watch(moodEntriesProvider);
  
  return moodsAsync.when(
    data: (moods) => AsyncValue.data(MoodStats.fromMoodList(moods)),
    loading: () => const AsyncValue.loading(),
    error: (error, stackTrace) => AsyncValue.error(error, stackTrace),
  );
});

// Mood tracking provider for daily mood
final dailyMoodProvider = StateNotifierProvider<DailyMoodNotifier, AsyncValue<MoodEntry?>>((ref) {
  return DailyMoodNotifier();
});

class DailyMoodNotifier extends StateNotifier<AsyncValue<MoodEntry?>> {
  DailyMoodNotifier() : super(const AsyncValue.data(null)) {
    _loadTodaysMood();
  }

  static const Uuid _uuid = Uuid();

  Future<void> _loadTodaysMood() async {
    final today = DateTime.now().toIso8601String().split('T')[0];
    state = const AsyncValue.loading();
    try {
      final mood = await DatabaseService.getMoodByDate(today);
      state = AsyncValue.data(mood);
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> setTodaysMood(String mood) async {
    final today = DateTime.now().toIso8601String().split('T')[0];
    final moodEntry = MoodEntry(
      id: _uuid.v4(),
      date: today,
      mood: mood,
      createdAt: DateTime.now(),
    );
    
    try {
      await DatabaseService.createMoodEntry(moodEntry);
      await _loadTodaysMood();
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> refresh() async {
    await _loadTodaysMood();
  }
}
