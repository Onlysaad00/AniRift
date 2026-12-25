// A cross-platform production launcher (no shell-specific NODE_ENV assignment).
process.env.NODE_ENV = 'production';
await import('../server/index.js');
