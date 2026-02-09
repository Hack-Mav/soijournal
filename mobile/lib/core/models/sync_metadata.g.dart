// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'sync_metadata.dart';

// ***************************************************************************
// JsonSerializableGenerator
// ***************************************************************************

SyncMetadata _$SyncMetadataFromJson(Map<String, dynamic> json) => SyncMetadata(
      deviceId: json['device_id'] as String,
      vectorClock: json['vector_clock'] as String,
      lastSyncAt: json['last_sync_at'] == null
          ? null
          : DateTime.parse(json['last_sync_at'] as String),
    );

Map<String, dynamic> _$SyncMetadataToJson(SyncMetadata instance) =>
    <String, dynamic>{
      'device_id': instance.deviceId,
      'vector_clock': instance.vectorClock,
      'last_sync_at': instance.lastSyncAt?.toIso8601String(),
    };
