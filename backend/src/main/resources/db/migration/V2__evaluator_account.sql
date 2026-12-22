-- Reserved read-only login. No membership or references to operational workspaces.
CREATE TABLE evaluator_account (
    username VARCHAR(40) PRIMARY KEY CHECK (username = 'evaluator'),
    account_role VARCHAR(16) NOT NULL CHECK (account_role = 'AUDITOR'),
    password_hash VARCHAR(60) NOT NULL CHECK (length(password_hash) = 60 AND password_hash LIKE '$2%')
);
