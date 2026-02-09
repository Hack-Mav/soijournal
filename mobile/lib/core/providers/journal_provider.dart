import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:soijournal_mobile/core/models/journal_entry.dart';
import 'package:soijournal_mobile/core/services/database_service.dart';

// Journal entries provider
final journalEntriesProvider = StateNotifierProvider<JournalEntriesNotifier, AsyncValue<List<JournalEntry>>>((ref) {
  return JournalEntriesNotifier();
});

class JournalEntriesNotifier extends StateNotifier<AsyncValue<List<JournalEntry>>> {
  JournalEntriesNotifier() : super(const AsyncValue.loading()) {
    _loadEntries();
  }

  Future<void> _loadEntries() async {
    state = const AsyncValue.loading();
    try {
      final entries = await DatabaseService.getAllEntries();
      state = AsyncValue.data(entries);
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> _loadEntriesOptimistic() async {
    if (state.isLoading) return; // Prevent duplicate loading
    
    state = const AsyncValue.loading();
    try {
      final entries = await DatabaseService.getAllEntries();
      state = AsyncValue.data(entries);
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> refresh() async {
    await _loadEntries();
  }

  Future<void> addEntry(JournalEntry entry) async {
    // Optimistic update
    final previousState = state;
    final newEntries = [...(state.value ?? []), entry];
    state = AsyncValue.data(newEntries);
    
    try {
      await DatabaseService.createEntry(entry);
      await _loadEntriesOptimistic();
    } catch (error, stackTrace) {
      // Rollback on error
      state = previousState;
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> updateEntry(JournalEntry entry) async {
    // Optimistic update
    final previousState = state;
    final currentEntries = state.value ?? [];
    final newEntries = currentEntries.map((e) => e.id == entry.id ? entry : e).toList();
    state = AsyncValue.data(newEntries);
    
    try {
      await DatabaseService.updateEntry(entry);
      await _loadEntriesOptimistic();
    } catch (error, stackTrace) {
      // Rollback on error
      state = previousState;
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<void> deleteEntry(String entryId) async {
    // Optimistic update
    final previousState = state;
    final currentEntries = state.value ?? [];
    final newEntries = currentEntries.where((e) => e.id != entryId).toList();
    state = AsyncValue.data(newEntries);
    
    try {
      await DatabaseService.deleteEntry(entryId);
      await _loadEntriesOptimistic();
    } catch (error, stackTrace) {
      // Rollback on error
      state = previousState;
      state = AsyncValue.error(error, stackTrace);
    }
  }

  Future<List<JournalEntry>> searchEntries(String query) async {
    try {
      return await DatabaseService.searchEntries(query);
    } catch (error) {
      return [];
    }
  }

  Future<List<JournalEntry>> getEntriesByDateRange(DateTime startDate, DateTime endDate) async {
    try {
      return await DatabaseService.getEntriesByDateRange(startDate, endDate);
    } catch (error) {
      return [];
    }
  }
}

// Single entry provider
final entryProvider = FutureProvider.family<JournalEntry?, String>((ref, entryId) async {
  return await DatabaseService.getEntry(entryId);
});

// Journal search provider
final journalSearchProvider = StateNotifierProvider<JournalSearchNotifier, AsyncValue<List<JournalEntry>>>((ref) {
  return JournalSearchNotifier();
});

class JournalSearchNotifier extends StateNotifier<AsyncValue<List<JournalEntry>>> {
  JournalSearchNotifier() : super(const AsyncValue.data([]));

  Future<void> search(String query) async {
    if (query.isEmpty) {
      state = const AsyncValue.data([]);
      return;
    }

    state = const AsyncValue.loading();
    try {
      final entries = await DatabaseService.searchEntries(query);
      state = AsyncValue.data(entries);
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }

  void clearSearch() {
    state = const AsyncValue.data([]);
  }
}

// Journal statistics provider
final journalStatsProvider = Provider<AsyncValue<JournalStats>>((ref) {
  final entriesAsync = ref.watch(journalEntriesProvider);
  
  return entriesAsync.when(
    data: (entries) => AsyncValue.data(_calculateStats(entries)),
    loading: () => const AsyncValue.loading(),
    error: (error, stackTrace) => AsyncValue.error(error, stackTrace),
  );
});

JournalStats _calculateStats(List<JournalEntry> entries) {
  final totalEntries = entries.length;
  final thisWeek = DateTime.now().subtract(const Duration(days: 7));
  final thisMonth = DateTime.now().subtract(const Duration(days: 30));
  
  final entriesThisWeek = entries.where((e) => 
    e.createdAt.isAfter(thisWeek)).length;
  final entriesThisMonth = entries.where((e) => 
    e.createdAt.isAfter(thisMonth)).length;
  
  final moodCounts = <String, int>{};
  for (final entry in entries) {
    if (entry.mood != null) {
      moodCounts[entry.mood!] = (moodCounts[entry.mood!] ?? 0) + 1;
    }
  }

  return JournalStats(
    totalEntries: totalEntries,
    entriesThisWeek: entriesThisWeek,
    entriesThisMonth: entriesThisMonth,
    moodCounts: moodCounts,
  );
}

class JournalStats {
  final int totalEntries;
  final int entriesThisWeek;
  final int entriesThisMonth;
  final Map<String, int> moodCounts;

  const JournalStats({
    required this.totalEntries,
    required this.entriesThisWeek,
    required this.entriesThisMonth,
    required this.moodCounts,
  });
}
