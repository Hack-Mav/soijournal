import 'package:json_annotation/json_annotation.dart';

part 'settings.g.dart';

@JsonSerializable()
class Settings {
  final int? id;
  final String key;
  final String valueEncrypted;
  final DateTime createdAt;
  final DateTime updatedAt;

  const Settings({
    this.id,
    required this.key,
    required this.valueEncrypted,
    required this.createdAt,
    required this.updatedAt,
  });

  factory Settings.create({
    required String key,
    required String valueEncrypted,
  }) {
    final now = DateTime.now();
    return Settings(
      key: key,
      valueEncrypted: valueEncrypted,
      createdAt: now,
      updatedAt: now,
    );
  }

  Settings copyWith({
    String? valueEncrypted,
    DateTime? updatedAt,
  }) {
    return Settings(
      id: id,
      key: key,
      valueEncrypted: valueEncrypted ?? this.valueEncrypted,
      createdAt: createdAt,
      updatedAt: updatedAt ?? DateTime.now(),
    );
  }

  factory Settings.fromJson(Map<String, dynamic> json) =>
      _$SettingsFromJson(json);

  Map<String, dynamic> toJson() => _$SettingsToJson(this);

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'key': key,
      'value_encrypted': valueEncrypted,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  factory Settings.fromMap(Map<String, dynamic> map) {
    return Settings(
      id: map['id'] as int?,
      key: map['key'] as String,
      valueEncrypted: map['value_encrypted'] as String,
      createdAt: DateTime.parse(map['created_at'] as String),
      updatedAt: DateTime.parse(map['updated_at'] as String),
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is Settings &&
        other.id == id &&
        other.key == key &&
        other.valueEncrypted == valueEncrypted &&
        other.createdAt == createdAt &&
        other.updatedAt == updatedAt;
  }

  @override
  int get hashCode {
    return Object.hash(
      id,
      key,
      valueEncrypted,
      createdAt,
      updatedAt,
    );
  }

  @override
  String toString() {
    return 'Settings(id: $id, key: $key, createdAt: $createdAt)';
  }
}
