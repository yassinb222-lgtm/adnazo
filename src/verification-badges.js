// Verification Badges Display Component
// This file provides reusable functions to display verification badges

const verificationLevels = [
    {
        id: 1,
        name: "Basic",
        maxAds: 50
    },
    {
        id: 2,
        name: "Business",
        maxAds: 500
    },
    {
        id: 3,
        name: "Premium",
        maxAds: 999999
    }
];

const VerificationBadges = {
    // Get verification badge based on status
    getVerificationBadge: function(status) {
        if (status === 'approved') {
            return '<span class="verified-badge">\n✔ Verified\n</span>';
        }
        if (status === 'pending') {
            return '⏳ Pending';
        }
        return '❌ Not Verified';
    },
    
    // Get rating stars HTML based on rating (1-5)
    getRatingStars: function(rating) {
        const rounded = Math.round(rating);
        const stars = '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
        return '<div class="rating-stars">\n' + stars + '\n</div>';
    },
    
    // Get online status HTML
    getOnlineStatus: function(isOnline) {
        if (isOnline) {
            return '<span class="chat-online"></span>\n\n<span>Online</span>';
        }
        return '<span>Offline</span>';
    },
    
    // Get notification count badge HTML
    getNotificationBadge: function(count) {
        return '<span\nid="notificationCount"\nclass="notification-badge">\n\n' + (count || 0) + '\n\n</span>';
    },
    
    // Check if advertiser can publish premium ads
    canPublishPremiumAds: function(verificationStatus) {
        return verificationStatus === 'approved';
    },
    
    // Get badge HTML for a verified advertiser
    getAdvertiserBadge: function(verified, verificationLevel, verifiedBrand) {
        if (!verified) return '';
        
        const level = verificationLevel || 'basic';
        const levelColors = {
            basic: { bg: '#e0e0e0', color: '#333', icon: '✓' },
            business: { bg: '#fff9c4', color: '#f57f17', icon: '✓' },
            premium: { bg: '#fce4ec', color: '#c2185b', icon: '★' }
        };
        
        const colors = levelColors[level] || levelColors.basic;
        let badge = '<span class="verification-badge" style="display: inline-flex; align-items: center; gap: 4px; background: ' + colors.bg + '; color: ' + colors.color + '; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: bold;">' + colors.icon + ' Verified ' + level.charAt(0).toUpperCase() + level.slice(1) + '</span>';
        
        if (verifiedBrand) {
            badge += ' <span class="brand-verification-badge" style="display: inline-flex; align-items: center; gap: 4px; background: #9c27b0; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: bold;">★ Verified Brand</span>';
        }
        
        return badge;
    },
    
    // Get verification status display
    getStatusDisplay: function(status, verificationLevel, verificationDate) {
        const statusConfig = {
            pending: { text: 'Pending Review', color: '#ff9800', bg: '#fff3e0' },
            approved: { text: 'Approved', color: '#4caf50', bg: '#e8f5e9' },
            rejected: { text: 'Rejected', color: '#f44336', bg: '#ffebee' },
            documents_requested: { text: 'Additional Documents Required', color: '#2196F3', bg: '#e3f2fd' }
        };
        
        const config = statusConfig[status] || statusConfig.pending;
        let html = '<div style="padding: 10px; border-radius: 4px; background: ' + config.bg + '; color: ' + config.color + '; font-weight: bold; margin-bottom: 10px;">' + config.text + '</div>';
        
        if (verificationLevel) {
            html += '<div style="font-size: 14px; color: #666; margin-bottom: 5px;">Level: <strong>' + verificationLevel.charAt(0).toUpperCase() + verificationLevel.slice(1) + '</strong></div>';
        }
        
        if (verificationDate) {
            html += '<div style="font-size: 14px; color: #666; margin-bottom: 5px;">Verified on: <strong>' + new Date(verificationDate).toLocaleDateString() + '</strong></div>';
        }
        
        return html;
    },
    
    // Get verification level description
    getLevelDescription: function(level) {
        const descriptions = {
            basic: 'Basic verification with commercial register document',
            business: 'Business verification with commercial register and tax certificate',
            premium: 'Premium verification with all documents including company certificate'
        };
        return descriptions[level] || descriptions.basic;
    },
    
    // Render verification section for advertiser profile
    renderVerificationSection: function(data) {
        if (!data) return '<div>No verification data available</div>';
        
        let html = '<div class="verification-section card" style="background: var(--bg-secondary); padding: 20px; border-radius: 8px; box-shadow: var(--shadow-card); border: 1px solid var(--border-color);">';
        html += '<h3 style="margin-bottom: 15px; color: var(--text-primary);">Verification Status</h3>';
        
        if (data.verified) {
            html += this.getAdvertiserBadge(data.verified, data.verificationLevel, data.verifiedBrand);
            html += '<div style="margin-top: 10px; font-size: 14px; color: var(--text-secondary);">' + this.getLevelDescription(data.verificationLevel) + '</div>';
            if (data.verificationDate) {
                html += '<div style="margin-top: 5px; font-size: 14px; color: var(--text-secondary);">Verified on: <strong>' + new Date(data.verificationDate).toLocaleDateString() + '</strong></div>';
            }
        } else if (data.requestStatus) {
            html += this.getStatusDisplay(data.requestStatus, data.verificationLevel, data.verificationDate);
            
            if (data.rejectionReason) {
                html += '<div style="margin-top: 10px; padding: 10px; background: var(--danger-light); border-radius: 4px; color: var(--danger);"><strong>Rejection Reason:</strong> ' + data.rejectionReason + '</div>';
            }
            
            if (data.requestedDocuments) {
                html += '<div style="margin-top: 10px; padding: 10px; background: var(--primary-light); border-radius: 4px; color: var(--accent-primary);"><strong>Requested Documents:</strong> ' + data.requestedDocuments + '</div>';
            }
        } else {
            html += '<div style="padding: 15px; background: var(--bg-tertiary); border-radius: 4px; color: var(--text-secondary);">This advertiser has not submitted a verification request yet.</div>';
        }
        
        html += '</div>';
        return html;
    }
};

// Export for Node.js if needed
if (typeof module !== 'undefined' && module.exports) {
    module.exports = VerificationBadges;
}

// Make available globally for browser
if (typeof window !== 'undefined') {
    window.VerificationBadges = VerificationBadges;
}