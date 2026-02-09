import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class EditorScreen extends ConsumerStatefulWidget {
  final String? entryId;

  const EditorScreen({super.key, this.entryId});

  @override
  ConsumerState<EditorScreen> createState() => _EditorScreenState();
}

class _EditorScreenState extends ConsumerState<EditorScreen> {
  final _titleController = TextEditingController();
  final _contentController = TextEditingController();

  @override
  void dispose() {
    _titleController.dispose();
    _contentController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Journal Entry'),
        actions: [
          IconButton(
            onPressed: () {
              // TODO: Save entry
              Navigator.of(context).pop();
            },
            icon: const Icon(Icons.save),
          ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          children: [
            TextField(
              controller: _titleController,
              decoration: const InputDecoration(
                labelText: 'Title',
                border: OutlineInputBorder(),
              ),
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 16),
            Expanded(
              child: TextField(
                controller: _contentController,
                decoration: const InputDecoration(
                  labelText: 'Write your thoughts...',
                  border: InputBorder.none,
                  hintText: 'Start writing...',
                ),
                maxLines: null,
                expands: true,
                textAlignVertical: TextAlignVertical.top,
              ),
            ),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
              children: [
                IconButton.outlined(
                  onPressed: () {
                    // TODO: Add mood
                  },
                  icon: const Icon(Icons.mood),
                ),
                IconButton.outlined(
                  onPressed: () {
                    // TODO: Add tags
                  },
                  icon: const Icon(Icons.tag),
                ),
                IconButton.outlined(
                  onPressed: () {
                    // TODO: Add media
                  },
                  icon: const Icon(Icons.photo),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
