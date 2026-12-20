# Spec Delta

## MODIFIED Requirements

### Requirement: How a command line is matched with the full-suite command
A command line SHALL match the full-suite command when one of its parts, split at `&&`, `||`, `;`, `|` and line breaks, equals that command, alone or followed only by redirections, with runs of spaces compared as one space and leading variable assignments and the wrappers `env`, `nohup`, `time`, `nice` and `timeout` dropped. The one-file command, a full-suite command inside a quoted shell string and a heredoc body up to its delimiter line SHALL NOT match.

#### Scenario: One-file command passes
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `make test FILE=api/tests/test_orders.py`
- **THEN** the command is not blocked

#### Scenario: Full suite inside a longer command line
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `cd api && make test`
- **THEN** the command is blocked

#### Scenario: Full suite wrapped in another program
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `CI=1 timeout 900 make test`
- **THEN** the command is blocked

#### Scenario: Full suite inside a quoted shell string
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `bash -c "make test"`
- **THEN** the kit does not block it

#### Scenario: Extra spaces
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `make  test`
- **THEN** the command is blocked

#### Scenario: Full suite with its output piped
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `make test 2>&1 | tail -20`
- **THEN** the command is blocked

#### Scenario: Full suite as a line of a heredoc body
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of three lines: `cat > notes.md <<'EOF'`, then `make test`, then `EOF`
- **THEN** the command is not blocked

#### Scenario: Full suite on the line of the heredoc operator
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of three lines: `make test <<EOF`, then `input`, then `EOF`
- **THEN** the command is blocked

#### Scenario: Heredoc with leading tabs before the delimiter
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of three lines: `cat > notes.md <<-EOF`, then a tab and `make test`, then a tab and `EOF`
- **THEN** the command is not blocked

#### Scenario: Heredoc with a double-quoted delimiter
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of three lines: `cat > notes.md <<"EOF"`, then `make test`, then `EOF`
- **THEN** the command is not blocked

#### Scenario: Full suite after the delimiter line
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of four lines: `cat > notes.md <<EOF`, then `text`, then `EOF`, then `make test`
- **THEN** the command is blocked

#### Scenario: Two heredocs on one line
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of five lines: `cat > a.md <<A && cat > b.md <<B`, then `make test`, then `A`, then `make test`, then `B`
- **THEN** the command is not blocked

#### Scenario: Heredoc without a delimiter line
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of two lines: `cat > notes.md <<EOF`, then `make test`
- **THEN** the command is not blocked

#### Scenario: Here-string is not a heredoc
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of two lines: `cat <<<EOF`, then `make test`
- **THEN** the command is blocked
