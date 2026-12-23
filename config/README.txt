Traditional hosting only
Keep this directory outside the web document root. The installer uses install.key
for setup and writes local.php for the MySQL connection. Allow the web process to
write here during setup. After installation keep local.php private and readable
by PHP, and revoke directory write access. Never publish this folder.

Docker Compose and Kubernetes use environment variables instead.
