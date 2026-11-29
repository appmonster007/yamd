# Spec Delta

## Purpose

Lets a user save and quickly re-run SQL writes (`UPDATE`/`DELETE`/`INSERT`) against their own CSV, JSON or SQLite data, through a path that only ever runs on an explicit, user-initiated command — never from opening, previewing, building or exporting a note.

## ADDED Requirements

### Requirement: Write-query files are isolated from automatic execution
A write-query file's SQL MUST NOT run as a side effect of opening it, previewing it, previewing or building any note (including one that names or links to it), exporting, or any diagnostics pass. It SHALL run only when the user invokes a run command naming that specific file.

#### Scenario: Opening a write-query file
- **WHEN** a write-query file is opened in the editor or shown in the Markdown preview
- **THEN** no statement in it runs and no data file it names is read

#### Scenario: Note referencing a write query
- **WHEN** a note's text mentions or links to a write-query file
- **THEN** opening, previewing or building that note does not run the write-query file

### Requirement: Write-query file format
A write-query file SHALL have a `source="file"` attribute, naming its CSV, JSON or SQLite data file, as a SQL comment on its first line, followed by one or more SQL statements. `YAMD: New Write Query` SHALL create one with this header and a placeholder statement, and SHALL NOT execute it.

#### Scenario: Minimal write query
- **WHEN** a write-query file contains `-- source="applications.csv"` followed by `UPDATE applications SET status = 'Closed' WHERE status = 'Applied' AND applied < date('now','-60 day');`
- **THEN** running the file targets `applications.csv` and applies that statement

### Requirement: Folder scope
Resolving a write-query file's `source=` SHALL use the same scope rule as a read query: a path outside the workspace, or that escapes it through a symlink, SHALL be refused before anything is read or written.

#### Scenario: Source outside the workspace
- **WHEN** `source=` names a file outside every workspace folder
- **THEN** the run is refused and no file is read or written

### Requirement: Confirmation before first write
The first write-query run against a given data file in a session SHALL ask the user to confirm before any statement is applied. A declined confirmation SHALL leave the file unchanged.

#### Scenario: First write to a file this session
- **WHEN** the user runs a write query against `crm.sqlite` for the first time in the session
- **THEN** a dialog names `crm.sqlite` and asks to allow the write, and the write applies only after it is allowed

#### Scenario: Second write in the same session
- **WHEN** the user runs a second write query against the same already-confirmed `crm.sqlite` in the same session
- **THEN** no further confirmation is asked

### Requirement: Stale-file check
Before applying a write, the data file's modification time SHALL be compared against the last time its contents were read. If it changed, the write SHALL be refused and the user asked to reload before retrying.

#### Scenario: Changed on disk
- **WHEN** another program changes `applications.csv` after YAMD last read it, and the user then runs a write query against it
- **THEN** the write is refused and the user is asked to reload the file

### Requirement: Transactional apply
Every statement in a write-query file SHALL be applied as one transaction. If any statement errors, none of the file's statements SHALL take effect.

#### Scenario: A later statement fails
- **WHEN** a write-query file has three statements and the second one errors
- **THEN** the data file is unchanged by all three, and the error is reported

### Requirement: Per-backend write mechanics
For a CSV or JSON source, the transaction SHALL be applied to an in-memory copy loaded the same way a read query loads it, and the file's contents SHALL then be replaced in one write. For a SQLite source, the result SHALL be written to a temporary file and moved into place atomically. Neither SHALL leave partial content on a refused or failed run.

#### Scenario: CSV write applied
- **WHEN** a write query updates two rows of `applications.csv` and the transaction succeeds
- **THEN** the file's contents are replaced with the updated table in one write

#### Scenario: Refused run leaves the file untouched
- **WHEN** a write query's confirmation is declined, or its stale-file check fails
- **THEN** the data file's bytes on disk are unchanged

### Requirement: Write log
Every write that commits SHALL be recorded in a "YAMD Databases" output channel, naming the data file, the number of statements applied and the time.

#### Scenario: Logged write
- **WHEN** a write query commits successfully
- **THEN** an entry naming the data file and the time appears in the "YAMD Databases" output channel

### Requirement: Running a write query by name
`YAMD: Run Write Query` SHALL list the write-query files found under `.yamd/queries/` and elsewhere in the workspace in a Quick Pick, and run the chosen file through confirmation, the stale-file check and the transaction above.

#### Scenario: Run by name
- **WHEN** the user runs `YAMD: Run Write Query` and picks a file named "close-stale-applications"
- **THEN** that file is resolved, confirmed if needed, checked for staleness, and its statements run as one transaction

### Requirement: Disabled in an untrusted workspace
In an untrusted workspace, `YAMD: Run Write Query` SHALL be refused without running anything.

#### Scenario: Untrusted workspace
- **WHEN** the workspace is untrusted and the user runs `YAMD: Run Write Query`
- **THEN** the command reports that writes are disabled until the workspace is trusted, and no file is read or written
