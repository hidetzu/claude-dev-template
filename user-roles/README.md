# 役ごとのセッション起動（自分の端末に入れる）

業務のリポジトリにファイルを足さずに使う。

```powershell
node user-roles/install.mjs
```

入れたあとは、作業するリポジトリの中で、役ごとに端末を開いて実行する。

```powershell
node $HOME\.claude\roles\start-role.mjs pm
node $HOME\.claude\roles\start-role.mjs dispatcher
node $HOME\.claude\roles\start-role.mjs reviewer          # Codex なら reviewer codex
```

- `--dry-run`：何も作らず、起動する形だけを出す。
- `--project NAME`：セッション名の頭を決める。ディレクトリ名が同じ案件があるときに使う。一度指定すればリポジトリの git の設定に残る。
- `--base BRANCH`：既定ブランチが分からないと言われたとき。
- 役の中身は `~/.claude/roles/roles.md` を直接直す。
- worktree はリポジトリの `.claude/worktrees/` に作り、`.git/info/exclude` で除外する。
