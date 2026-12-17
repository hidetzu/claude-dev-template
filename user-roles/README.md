# 役ごとのセッション起動（自分の端末に入れる）

業務のリポジトリにファイルを足さずに使う。

```powershell
node user-roles/selftest.mjs     # node と git だけで確かめる
node user-roles/install.mjs
```

## 作業ディレクトリ

案件ごとにフォルダを作り、AGENTS.md に対象のリポジトリと案件の決まりを書く。Codex はこれをそのまま読む。
Claude Code にも同じ内容を読ませるため、次の 1 行だけの CLAUDE.md を並べて置く。

```markdown
@AGENTS.md
```

AGENTS.md の例：

```markdown
## リポジトリ

- api: https://git-codecommit.ap-northeast-1.amazonaws.com/v1/repos/api
- https://github.com/example/web.git
```

`名前:` を省くと、URL の最後の部分が名前になる。URL にパスワードやトークンは書かない。

## 起動

作業ディレクトリで、役ごとに端末を開いて実行する。

```powershell
node $HOME\.claude\roles\start-role.mjs pm
node $HOME\.claude\roles\start-role.mjs dispatcher
node $HOME\.claude\roles\start-role.mjs reviewer          # Codex なら reviewer codex
```

- `--dry-run`：何も作らず、起動する形だけを出す。
- `--project NAME`：セッション名の頭を決める。フォルダ名が同じ案件があるときに使う。一度指定すれば `.roles/project` に残る。
- 役の中身は `~/.claude/roles/roles.md` を直接直す。
- コードは役とワーカーごとに `.roles/<名前>/<リポジトリ>` に clone する。自動では消さない。
