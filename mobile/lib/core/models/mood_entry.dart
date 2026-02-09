import 'package:json_annotation/json_annotation.dart';
import 'package:uuid/uuid.dart';

part 'mood_entry.g.dart';

@JsonSerializable()
class MoodEntry {
  final String id;
  final String date; // Format: YYYY-MM-DD
  final String mood;
  final DateTime createdAt;

  const MoodEntry({
    required this.id,
    required this.date,
    required this.mood,
    required this.createdAt,
  });

  factory MoodEntry.create({
    required String date,
    required String mood,
  }) {
    return MoodEntry(
      id: const Uuid().v4(),
      date: date,
      mood: mood,
      createdAt: DateTime.now(),
    );
  }

  factory MoodEntry.fromJson(Map<String, dynamic> json) =>
      _$MoodEntryFromJson(json);

  Map<String, dynamic> toJson() => _$MoodEntryToJson(this);

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'date': date,
      'mood': mood,
      'created_at': createdAt.toIso8601String(),
    };
  }

  factory MoodEntry.fromMap(Map<String, dynamic> map) {
    return MoodEntry(
      id: map['id'] as String,
      date: map['date'] as String,
      mood: map['mood'] as String,
      createdAt: DateTime.parse(map['created_at'] as String),
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is MoodEntry &&
        other.id == id &&
        other.date == date &&
        other.mood == mood &&
        other.createdAt == createdAt;
  }

  @override
  int get hashCode {
    return Object.hash(id, date, mood, createdAt);
  }

  @override
  String toString() {
    return 'MoodEntry(id: $id, date: $date, mood: $mood)';
  }
}
