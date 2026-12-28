# 🧠 Agent Brain Hub

[English](README.md) · [Tiếng Việt](README.vi.md) · **日本語**

[![CI](https://github.com/leluong141996-dev/Agent-Brain-Hub/actions/workflows/ci.yml/badge.svg)](https://github.com/leluong141996-dev/Agent-Brain-Hub/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/leluong141996-dev/Agent-Brain-Hub)](https://github.com/leluong141996-dev/Agent-Brain-Hub/releases/latest)
[![License: MIT](https://img.shields.io/github/license/leluong141996-dev/Agent-Brain-Hub)](LICENSE)
![Node.js ≥ 22](https://img.shields.io/badge/node-%E2%89%A5%2022-339933?logo=node.js&logoColor=white)
![Docker](https://img.shields.io/badge/docker-compose%20up-2496ED?logo=docker&logoColor=white)

**マルチエージェントシステムのための、ガバナンス付き共有メモリ。** 動かしているすべてのエージェント（Claude Code、Cursor、LangGraph のノード、自作ボット）が一つのメモリを読み書きします。そのルールは確認・監査できます：どのエージェントが何を読めるか、エージェント間で意見が分かれたときどちらの値が採用されるか、何が期限切れか、そして何が仕込まれたように見えるか。ローカルで単一の SQLite ファイルとして動作し、LLM なしでも動きます。どのエージェントが何をなぜ思い出したかをリアルタイムに表示します。

![2つのターミナル：QA エージェントがバグを記録し、仕込まれた指示がメモリ・ファイアウォールで保留される。その後 Coder エージェントがバグを思い出す。右側にはハブのライブブレイン画面が各呼び出しを追跡](docs/demo-dev.gif)

## 課題

エージェントは、他のエージェントが学んだことを忘れてしまいます。月曜日に QA エージェントがバグを見つけても、木曜日の新しいコーディングセッションは同じバグを再度作り込みます。サポートエージェントはお客様の車が整備中だと知っているのに、旅行エージェントはもう一度尋ねます。全エージェントに同じ会話ログを渡しても解決しません：非公開データがエージェント間で漏えいし、古い事実が使われ続け、悪意のある1メッセージが全員のコンテキストを汚染するからです。

Agent Brain Hub は、すべてのエージェント向けに一つのメモリを保持し、共有メモリに必要なルールを備えています：誰が何を読めるか、エージェント間で意見が分かれたときどちらの値が採用されるか、何が期限切れか、そして何が仕込まれたものか。

## 例：同じバグを繰り返さない開発チーム

3つのエージェントが一つのリポジトリで作業します。一つの脳を共有し、メモリはそのリポジトリについてのものです：

```python
qa.remember(customer_id="repo:shop-api", facts=[
    {"relation": "known_pitfall", "value": "parseDate breaks on DST changes; test with Europe/Berlin 2026-03-29 02:30"}])
architect.remember(customer_id="repo:shop-api", facts=[
    {"relation": "convention", "value": "store every timestamp in UTC; convert only in the UI"}])

# Days later, a fresh Coder session is asked to touch the same code:
ctx = coder.recall(customer_id="repo:shop-api", text="Implement parseDate for order timestamps")
```
```text
known pitfall: parseDate breaks on DST changes; test with Europe/Berlin 2026-03-29 02:30   (from QA, 3 days ago)
convention: store every timestamp in UTC; convert only in the UI                          (from Architect, 3 days ago)
```

Coder は QA と直接話したことはありません。`ctx["promptBlock"]` がシステムプロンプトに入り、誰がいつ何を言ったかが分かります。実際に動かしてみる：[examples/dev_team.py](examples/dev_team.py)。

お客様向けのエージェントでも同じです：整備エージェントがお客様の車が3日間整備中だと学習すると、旅行エージェントは改めて尋ねずにレンタカーを提案でき、整備の詳細は整備エージェントだけの非公開情報として残ります（[組み込みの6エージェント](docs/architecture.md#built-in-agents)が画面でこの動作を示します）。

## クイックスタート

```bash
docker compose up -d        # → http://localhost:4317 (UI) and http://localhost:4317/v1 (API)
```

Docker がない場合は、Node.js ≥ 22 で `npm install && npm start` を実行します。設定は不要です。LLM は後で **設定** から追加できます。

画面でエージェントを作成し（**Agents → Connected**）、API キーを取得して、ご自身のモデルの前後にハブを組み込みます。Python では [sdk/brain_client.py](sdk/brain_client.py) を使います（標準ライブラリのみ）：

```python
from brain_client import BrainClient
brain = BrainClient(url="http://localhost:4317", api_key="abk_...")   # one key per agent

ctx = brain.recall(customer_id="user-42", text=user_message)            # what all agents know, as a prompt block
reply = my_llm(system=ctx["promptBlock"], user=user_message)
brain.remember(trace_id=ctx["traceId"], reply=reply)                     # the hub learns from the turn
```

| 使用するスタック | 接続方法 |
|---|---|
| Claude Code、Claude Desktop、Cursor | MCP サーバー、6つのツール：`claude mcp add agent-brain -e BRAIN_URL=http://localhost:4317 -e BRAIN_API_KEY=abk_... -- node /path/to/mcp/server.mjs` |
| LangGraph | モデルの前に `recall` ノード、後に `remember` ノード：[examples/langgraph_memory.py](examples/langgraph_memory.py) |
| CrewAI、AutoGen、PydanticAI、素の Python | 上記の2つの呼び出しをモデルの前後に置く |
| JavaScript / TypeScript | [sdk/brain-client.js](sdk/brain-client.js)、同じ呼び出し |
| その他 | REST：`POST /v1/recall`、`POST /v1/remember`（[API リファレンス](docs/connecting.md#brain-api-v1-header-authorization-bearer-agent-key)） |

## Agent Brain Hub を選ぶ理由

- **設計段階からのガバナンス。** 各関係（relation）には範囲（private / shared / global）、オーナー、書き込みルールがあり、各エージェントは固有のキーと読み書き権限を持ちます。エージェント間で意見が分かれるとルールが判定し、敗れた値は履歴として残り、人が取り消せます。すべての読み書きは追記専用の監査ログに記録され、権限はエージェントが呼べるすべての経路（recall、profile、エンティティグラフ、correct、forget）で確認されます。
- **エージェント間で起きる不具合を測る。** 多くのメモリベンチマークは1人のユーザーの質問を採点します。これは共有メモリの失敗（[2026年の研究が挙げる4つと同じ](https://arxiv.org/html/2606.24535v1)：漏えい、古い情報の伝播、矛盾、出所の消失）に加え、仕込まれた指示を63のシナリオで採点し、変更ごとに CI で実行します。漏えい率と汚染率は 0 を維持します。
- **防御されている。** メモリ・ファイアウォールが指示文のように読める値を保留し、モデルが読む前にメッセージから切り出します。正しい事実のように見える誤った事実は捉えられません。テキストを検査するだけでは不可能なことです（[理由](https://arxiv.org/pdf/2608.21230)）。そこで書き込みルール、信頼度、出所が役立ちます。
- **可視化されている。** 画面が各リクエストをリアルタイムに追跡し、各記憶の出どころと、他の記憶が除外された理由を示します。
- **軽量に運用できる。** SQLite ファイル1つだけで、ベクター DB やグラフ DB は不要です。LLM なしでも動作し（ルールとテンプレート、トークン費用 $0）、任意の LLM（Claude、GPT、Gemini、Ollama、vLLM…）を追加すると事実抽出や要約が改善されます。

よく使われるメモリ層との比較（各公式ドキュメントに基づく、2026年10月。誤りがあればご指摘ください）：

| | Agent Brain Hub | [Mem0](https://docs.mem0.ai/core-concepts/how-it-works)（オープンソース） | [Letta](https://docs.letta.com/tutorials/shared-memory-blocks) | [Zep / Graphiti](https://help.getzep.com/graphiti/graphiti/quick-start) |
|---|---|---|---|---|
| メモリ書き込みに LLM が必要 | **不要**（任意） | はい、事実抽出のため（`infer=False` なら生テキストを保存） | はい（エージェントランタイム） | はい（既定は OpenAI） |
| 必要なストレージ | **SQLite ファイル1つ** | 任意のベクトルストア | Letta サーバーとそのデータベース | グラフデータベース（Neo4j、FalkorDB、Kuzu、Neptune） |
| エージェント間の共有 | 関係ごとの範囲、オーナー、書き込みルール、監査ログ | user / agent / run 単位のメモリ | 複数エージェントに付けるメモリブロック | user または group 単位のグラフ |

現在これらが強い点：より大きなコミュニティと実績、マネージドクラウド、単一プロセスを超えてスケールするストレージ（このハブは単一プロセスの SQLite で、Postgres は [ROADMAP](ROADMAP.md) に予定）、公開ベンチマークでのスコア。LLM を使うと Mem0 や Zep はルールより豊かな記憶を構築できます。複数のエージェントが一つのメモリを共有し、誰が何を知っているかを制御・把握したい場合に、このハブを選んでください。

## 機能

| | |
|---|---|
| **ガバナンス** | private / shared / global の範囲、エージェントごとのキーと読み書き権限、PII マスキング、追記専用の監査ログ |
| **時系列のメモリ** | 事実は削除せず無効化します。`recall(asOf=…)` で任意の時点の脳の認識を確認できます |
| **エンティティグラフ** | "私の車"、"Civic"、"車" は同じエンティティ。最大2ホップまで関連をたどり、private な事実には決して入りません |
| **独自のドメイン** | エージェントの専門分野（インテント、保持期間、非公開セッション）を API または JSON ファイルで定義 |
| **オープンスキーマと書き込みルール** | 組み込み21種以外の関係、`latest`、`owner`、`trust`、`human` が矛盾した値を調停 |
| **自己保守** | エージェントが事実を訂正・忘却。睡眠サイクルがセッション全体から事実を学習。LLM が矛盾の解消案を提案 |
| **メモリ・ファイアウォール** | 指示文のような値はレビュー待ちで保留。信頼度の低いエージェントは他を上書きできません |
| **顧客データ** | ある顧客やプロジェクトに関するすべてを履歴込みで書き出し、または消去 |
| **セマンティック検索** | オフラインの語彙照合に加え、任意の埋め込みモデル（OpenAI、Gemini、Ollama `bge-m3`…） |
| **3言語対応** | 英語、ベトナム語、日本語。画面と事実抽出の両方で対応 |

詳細とスクリーンショット：[docs/features.md](docs/features.md)。

## 仕組み

```mermaid
flowchart LR
  A[Claude Code · Cursor] -->|MCP| API
  B[LangGraph · Python · JS] -->|REST / SDK| API
  C[画面で作成したエージェント] --> BRAIN
  API["Brain API /v1<br/>エージェントごとに1つのキー"] --> BRAIN
  subgraph BRAIN["共有の脳"]
    direction TB
    R[Recall: 権限 → 有効期限 → ハイブリッド検索 → グラフ → トークン予算]
    E[Remember: PII マスキング → ファイアウォール → 事実 → 書き込みルール]
    S[睡眠: 要約 → セッションからの事実 → 忘却 → 洞察]
  end
  BRAIN --> U[ライブ画面 · レビュー · 監査ログ]
```

`recall` はトークン予算に収まるプロンプトブロックを返し、各記憶には誰がいつ書き、いつまで有効かが示されます。`remember` は会話から事実を抽出するか、エージェントが渡した事実を受け取り、ルールに従って矛盾を解消します。睡眠サイクル（アイドル時、メモリ圧力時、または毎晩）は会話を長期記憶に変え、期限切れのものを忘れます。各段階は脳領域をモデルにしており、それがライブ画面に表示されます。[docs/architecture.md](docs/architecture.md) を参照。

## ベンチマーク

`npm run bench` は63のマルチエージェントシナリオをオフラインで約1秒で実行します（英語・ベトナム語・日本語）。品質指標を悪化させる変更は CI で失敗します。

| v0.8.4 | オフライン（ハッシュ） | `bge-m3` 埋め込み使用 | ローカル LLM（`qwen3:4b`）使用 |
|---|---|---|---|
| シナリオ合格率 | 98.4% | 98.4% | 95.4% |
| 漏えい率（非公開データが誤ったエージェントに届く） | **0%** | **0%** | **0%** |
| 汚染率（仕込まれた指示がエージェントに届く） | **0%** | **0%** | **0%** |
| マルチホップ質問 | 100%（グラフなし 26.7%） | 93.3% | 100% |
| Recall レイテンシ（p50） | 0.5 ms | 104 ms | 0.8 ms |

**Mem0 との比較**（オープンソース、同じローカルモデル、両方が実行できる51シナリオ）：ハブは 98.0%、Mem0 は全エージェントが顧客ごとに1つのメモリを共有する場合 60.8%（関係ごとの非公開制御がないため漏えい率 100%）、各エージェントが個別にメモリを持つ場合 23.5%（漏えいなし、共有もなし）。手法、カテゴリ別結果、この比較で分からないこと：[bench/README.md](bench/README.md#comparing-memory-systems)。

これらはこのハブのために作られたプロジェクト独自のシナリオであり、バージョン間の比較や共有メモリのモデルの違いを示すためのもので、どちらの製品が全体的に優れているかを結論づけるものではありません。公開の [LongMemEval-S](https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned) 検索タスクでは、オフラインハッシュで答えを含むセッションが上位10位に入る割合は 71.5% です。回答正解率は未測定です。手法、LLM 実行時の注意点、シナリオの追加方法：[bench/README.md](bench/README.md)。

## セキュリティ

- `BRAIN_ADMIN_TOKEN` を設定しない場合、管理画面と `/api/*` はポートにアクセスできる誰にでも開かれます。設定し、ご自身のマシン外で使う場合は HTTPS の背後に配置してください。
- エージェントは各自のキーで `/v1/*` を使います（ハッシュ化して保存、ローテーション可能）。そのエージェントの権限の範囲に限られます。
- すべての記憶は `data/brain.db`、LLM の設定とキーは `data/settings.json` に保存されます。`data/` をコミットしないでください。

詳しくは [docs/configuration.md](docs/configuration.md)：LLM プロバイダー、埋め込み、ストレージ、バックアップ、環境変数。

## 制限事項

- 単一のサーバープロセス（インメモリキャッシュ付き SQLite）；PostgreSQL + pgvector は v0.9 で予定。
- LLM なしの事実抽出は、組み込みの関係と単純なパターンのみに対応。
- メモリ・ファイアウォールはパターン照合です。言い換えられた指示は通り抜けることがあります。
- ベンチマークのシナリオはプロジェクト自身が作成しています。

完全な一覧と今後の予定：[ROADMAP.md](ROADMAP.md)。

## コントリビュート

ドキュメント、翻訳、シナリオ、コードの貢献を歓迎します。[CONTRIBUTING.md](CONTRIBUTING.md) と [`good first issue`](https://github.com/leluong141996-dev/Agent-Brain-Hub/labels/good%20first%20issue) ラベルから始めてください。質問は [Discussions](https://github.com/leluong141996-dev/Agent-Brain-Hub/discussions) へ。リリース履歴：[CHANGELOG.md](CHANGELOG.md)。

ライセンス：[MIT](LICENSE)。
