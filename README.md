# 魔王対勇者

サイコロの目でカードを使って、12の職業から選んだ勇者3人と魔王が戦うボードゲーム。テストプレイ版。

- 1台で遊ぶ：席ごとに「人」か「CPU」を選ぶ
- オンラインで遊ぶ：「部屋を建てる」でパスワードを決めて、友達は同じパスワードで「部屋に入る」

## ファイル

| ファイル | 中身 |
|---|---|
| `index.html` | 画面 |
| `cards.js` | カードと道具のデータ |
| `engine.js` | ルールの処理とCPU |
| `scene.js` | 3Dの部屋と卓 |
| `net.js` | 通信（Firebase Realtime Database） |
| `config.js` | Firebaseのつなぎ先 |
| `database.rules.json` | Firebaseに貼るルール |
