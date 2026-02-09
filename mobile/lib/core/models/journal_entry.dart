import 'package:json_annotation/json_annotation.dart';
import 'package:uuid/uuid.dart';

part 'journal_entry.g.dart';

@JsonSerializable()
class JournalEntry {
  final String id;
  final String contentEncrypted;
  final String? mood;
  final DateTime createdAt;
  final DateTime updatedAt;

  const JournalEntry({
    required this.id,
    required this.contentEncrypted,
    this.mood,
    required this.createdAt,
    required this.updatedAt,
  });

  factory JournalEntry.create({
    required String contentEncrypted,
    String? mood,
  }) {
    final now = DateTime.now();
    return JournalEntry(
      id: const Uuid().v4(),
      contentEncrypted: contentEncrypted,
      mood: mood,
      createdAt: now,
      updatedAt: now,
    );
  }

  JournalEntry copyWith({
    String? contentEncrypted,
    String? mood,
    DateTime? updatedAt,
  }) {
    return JournalEntry(
      id: id,
      contentEncrypted: contentEncrypted ?? this.contentEncrypted,
      mood: mood ?? this.mood,
      createdAt: createdAt,
      updatedAt: updatedAt ?? DateTime.now(),
    );
  }

  factory JournalEntry.fromJson(Map<String, dynamic> json) =>
      _$JournalEntryFromJson(json);

  Map<String, dynamic> toJson() => _$JournalEntryToJson(this);

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'content_encrypted': contentEncrypted,
      'mood': mood,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  factory JournalEntry.fromMap(Map<String, dynamic> map) {
    return JournalEntry(
      id: map['id'] as String,
      contentEncrypted: map['content_encrypted'] as String,
      mood: map['mood'] as String?,
      createdAt: DateTime.parse(map['created_at'] as String),
      updatedAt: DateTime.parse(map['updated_at'] as String),
    );
  }

  bool get hasMood => mood != null && mood!.isNotEmpty;

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is JournalEntry &&
        other.id == id &&
        other.contentEncrypted == contentEncrypted &&
        other.mood == mood &&
        other.createdAt == createdAt &&
        other.updatedAt == updatedAt;
  }

  @override
  int get hashCode {
    return Object.hash(
      id,
      contentEncrypted,
      mood,
      createdAt,
      updatedAt,
    );
  }

  @override
  String toString() {
    return 'JournalEntry(id: $id, contentEncrypted: ${contentEncrypted.substring(0, 50)}..., '
           'mood: $mood, createdAt: $createdAt)';
  }
}
