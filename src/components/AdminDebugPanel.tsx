import React from 'react';

const AdminDebugPanel = () => {
  const handleAdminAccess = () => {
    // Dispatch custom event to trigger admin panel
    window.dispatchEvent(new CustomEvent('triggerAdminAccess'));
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 p-2 bg-red-600 text-white rounded-lg text-xs">
      <button
        onClick={handleAdminAccess}
        className="px-2 py-1 bg-white text-red-600 rounded font-bold"
      >
        ADMIN DEBUG
      </button>
      <div className="mt-1 text-xs">
        Press Ctrl+Shift+A or click 5x on admin link
      </div>
    </div>
  );
};

export default AdminDebugPanel;
