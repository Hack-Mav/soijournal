// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'audit_log.dart';

// ***************************************************************************
// JsonSerializableGenerator
// ***************************************************************************

AuditLog _$AuditLogFromJson(Map<String, dynamic> json) => AuditLog(
      id: json['id'] as String,
      timestamp: DateTime.parse(json['timestamp'] as String),
      action: json['action'] as String,
      metadataEncrypted: json['metadata_encrypted'] as String,
    );

Map<String, dynamic> _$AuditLogToJson(AuditLog instance) => <String, dynamic>{
      'id': instance.id,
      'timestamp': instance.timestamp.toIso8601String(),
      'action': instance.action,
      'metadata_encrypted': instance.metadataEncrypted,
    };
