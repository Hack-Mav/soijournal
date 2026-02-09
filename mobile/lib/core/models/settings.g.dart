// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'settings.dart';

// ***************************************************************************
// JsonSerializableGenerator
// ***************************************************************************

Settings _$SettingsFromJson(Map<String, dynamic> json) => Settings(
      id: json['id'] as int?,
      key: json['key'] as String,
      valueEncrypted: json['value_encrypted'] as String,
      createdAt: DateTime.parse(json['created_at'] as String),
      updatedAt: DateTime.parse(json['updated_at'] as String),
    );

Map<String, dynamic> _$SettingsToJson(Settings instance) => <String, dynamic>{
      'id': instance.id,
      'key': instance.key,
      'value_encrypted': instance.valueEncrypted,
      'created_at': instance.createdAt.toIso8601String(),
      'updated_at': instance.updatedAt.toIso8601String(),
    };
