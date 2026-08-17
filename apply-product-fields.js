const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying product fields migration...');

try {
    // Read and execute the migration
    const migrationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'add_product_fields.sql'), 'utf8');
    
    // Split by semicolon and execute each statement
    const statements = migrationSQL.split(';').filter(s => s.trim());
    
    // Get existing columns to avoid duplicate column errors
    const existingColumns = db.prepare("PRAGMA table_info(products)").all();
    const columnNames = existingColumns.map(c => c.name);
    
    statements.forEach(statement => {
        const trimmed = statement.trim();
        if (trimmed && !trimmed.startsWith('--')) {
            // Check if this is an ALTER TABLE statement
            if (trimmed.startsWith('ALTER TABLE')) {
                // Extract column name from the statement
                const match = trimmed.match(/ADD COLUMN\s+(\w+)/);
                if (match) {
                    const columnName = match[1];
                    if (columnNames.includes(columnName)) {
                        console.log(`Skipping: Column ${columnName} already exists`);
                        return;
                    }
                }
            }
            console.log('Executing:', trimmed.substring(0, 50) + '...');
            db.exec(trimmed);
        }
    });
    
    console.log('✓ Product fields migration applied successfully');
    
    // Verify the columns exist
    const columns = db.prepare("PRAGMA table_info(products)").all();
    const updatedColumnNames = columns.map(c => c.name);
    
    console.log('\nProducts table columns:');
    updatedColumnNames.forEach(col => console.log('  -', col));
    
    const requiredColumns = ['price', 'currency', 'country', 'status', 'views', 'favorites', 'website_url', 'sku', 'stock_quantity', 'min_order_quantity', 'origin'];
    const missingColumns = requiredColumns.filter(col => !updatedColumnNames.includes(col));
    
    if (missingColumns.length > 0) {
        console.log('\n⚠ Missing columns:', missingColumns.join(', '));
    } else {
        console.log('\n✓ All required columns exist');
    }
    
} catch (error) {
    console.error('Error applying migration:', error);
} finally {
    db.close();
}