// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'mood_entry.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

MoodEntry _$MoodEntryFromJson(Map<String, dynamic> json) => MoodEntry(
      id: json['id'] as String,
      date: json['date'] as String,
      mood: json['mood'] as String,
      createdAt: DateTime.parse(json['created_at'] as String),
    );

Map<String, dynamic> _$MoodEntryToJson(MoodEntry instance) => <String, dynamic>{
      'id': instance.id,
      'date': instance.date,
      'mood': instance.mood,
      'created_at': instance.createdAt.toIso8601String(),
    };
