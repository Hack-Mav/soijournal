import 'package:json_annotation/json_annotation.dart';
import 'package:uuid/uuid.dart';

part 'audit_log.g.dart';

@JsonSerializable()
class AuditLog {
  final String id;
  final DateTime timestamp;
  final String action;
  final String metadataEncrypted;

  const AuditLog({
    required this.id,
    required this.timestamp,
    required this.action,
    required this.metadataEncrypted,
  });

  factory AuditLog.create({
    required String action,
    required String metadataEncrypted,
  }) {
    return AuditLog(
      id: const Uuid().v4(),
      timestamp: DateTime.now(),
      action: action,
      metadataEncrypted: metadataEncrypted,
    );
  }

  factory AuditLog.fromJson(Map<String, dynamic> json) =>
      _$AuditLogFromJson(json);

  Map<String, dynamic> toJson() => _$AuditLogToJson(this);

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'timestamp': timestamp.toIso8601String(),
      'action': action,
      'metadata_encrypted': metadataEncrypted,
    };
  }

  factory AuditLog.fromMap(Map<String, dynamic> map) {
    return AuditLog(
      id: map['id'] as String,
      timestamp: DateTime.parse(map['timestamp'] as String),
      action: map['action'] as String,
      metadataEncrypted: map['metadata_encrypted'] as String,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is AuditLog &&
        other.id == id &&
        other.timestamp == timestamp &&
        other.action == action &&
        other.metadataEncrypted == metadataEncrypted;
  }

  @override
  int get hashCode {
    return Object.hash(
      id,
      timestamp,
      action,
      metadataEncrypted,
    );
  }

  @override
  String toString() {
    return 'AuditLog(id: $id, action: $action, timestamp: $timestamp)';
  }
}
