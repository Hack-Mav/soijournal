import 'package:json_annotation/json_annotation.dart';

part 'sync_metadata.g.dart';

@JsonSerializable()
class SyncMetadata {
  final String deviceId;
  final String vectorClock;
  final DateTime? lastSyncAt;

  const SyncMetadata({
    required this.deviceId,
    required this.vectorClock,
    this.lastSyncAt,
  });

  factory SyncMetadata.create({
    required String deviceId,
    required String vectorClock,
  }) {
    return SyncMetadata(
      deviceId: deviceId,
      vectorClock: vectorClock,
    );
  }

  SyncMetadata copyWith({
    String? vectorClock,
    DateTime? lastSyncAt,
  }) {
    return SyncMetadata(
      deviceId: deviceId,
      vectorClock: vectorClock ?? this.vectorClock,
      lastSyncAt: lastSyncAt ?? this.lastSyncAt,
    );
  }

  factory SyncMetadata.fromJson(Map<String, dynamic> json) =>
      _$SyncMetadataFromJson(json);

  Map<String, dynamic> toJson() => _$SyncMetadataToJson(this);

  Map<String, dynamic> toMap() {
    return {
      'device_id': deviceId,
      'vector_clock': vectorClock,
      'last_sync_at': lastSyncAt?.toIso8601String(),
    };
  }

  factory SyncMetadata.fromMap(Map<String, dynamic> map) {
    return SyncMetadata(
      deviceId: map['device_id'] as String,
      vectorClock: map['vector_clock'] as String,
      lastSyncAt: map['last_sync_at'] != null 
          ? DateTime.parse(map['last_sync_at'] as String)
          : null,
    );
  }

  bool get hasSynced => lastSyncAt != null;

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is SyncMetadata &&
        other.deviceId == deviceId &&
        other.vectorClock == vectorClock &&
        other.lastSyncAt == lastSyncAt;
  }

  @override
  int get hashCode {
    return Object.hash(
      deviceId,
      vectorClock,
      lastSyncAt,
    );
  }

  @override
  String toString() {
    return 'SyncMetadata(deviceId: $deviceId, vectorClock: $vectorClock, lastSyncAt: $lastSyncAt)';
  }
}
