import 'dart:typed_data';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'client.dart';

/// Supply a key on a RepaintBoundary containing only safe content.
class BlastoFeedbackSheet extends StatefulWidget {
  final BlastoClient client;
  final GlobalKey? screenshotKey;
  const BlastoFeedbackSheet(
      {super.key, required this.client, this.screenshotKey});

  @override
  State<BlastoFeedbackSheet> createState() => _FeedbackState();
}

class _FeedbackState extends State<BlastoFeedbackSheet> {
  String title = '', description = '';
  bool feature = false, attach = false, busy = false, failed = false;

  Future<Uint8List?> _capture() async {
    ui.Image? image;
    try {
      final view = widget.screenshotKey?.currentContext?.findRenderObject();
      if (view is! RenderRepaintBoundary || view.size.isEmpty) return null;
      image = await view.toImage(
          pixelRatio:
              (1280 / view.size.longestSide).clamp(0.01, 1.0).toDouble());
      final data = await image.toByteData(format: ui.ImageByteFormat.png);
      return data?.buffer.asUint8List();
    } catch (_) {
      return null;
    } finally {
      image?.dispose();
    }
  }

  Future<void> _submit() async {
    setState(() {
      busy = true;
      failed = false;
    });
    final png = attach
        ? await _capture()
            .timeout(const Duration(seconds: 2), onTimeout: () => null)
        : null;
    if (!mounted) return;
    final ok = feature
        ? await widget.client.submitFeatureRequest(title, description, png: png)
        : await widget.client.submitBug(title, description, png: png);
    if (!mounted) return;
    setState(() {
      busy = false;
      failed = !ok;
    });
    if (ok) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) => SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(
              16, 16, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(
                enabled: !busy,
                decoration: const InputDecoration(labelText: 'Title'),
                onChanged: (value) => setState(() => title = value.trim())),
            TextField(
                enabled: !busy,
                decoration: const InputDecoration(labelText: 'Details'),
                maxLines: 3,
                onChanged: (value) => description = value),
            CheckboxListTile(
                title: const Text('Feature request'),
                value: feature,
                onChanged: busy
                    ? null
                    : (value) => setState(() => feature = value == true)),
            if (widget.screenshotKey != null)
              CheckboxListTile(
                  title: const Text('Include screenshot'),
                  value: attach,
                  onChanged: busy
                      ? null
                      : (value) => setState(() => attach = value == true)),
            if (failed) const Text('Could not send. Try again.'),
            ElevatedButton(
                onPressed: busy || title.isEmpty ? null : _submit,
                child: const Text('Send')),
          ]),
        ),
      );
}
