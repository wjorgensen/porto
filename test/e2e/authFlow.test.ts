import { test, expect } from '@playwright/test'
import { hashEmail } from '~/core/ZkEmail'

test.describe('zkEmail Authentication Flow', () => {
  const testEmail = 'e2e-test@porto.sh'
  
  test.beforeEach(async ({ page }) => {
    // Navigate to Porto ID app
    await page.goto('http://localhost:3001') // Assuming ID app runs on 3001
  })

  test('should complete email verification and passkey registration flow', async ({ page }) => {
    // Step 1: Enter email on landing page
    await page.fill('input[type="email"]', testEmail)
    await page.click('button:has-text("Continue")')

    // Step 2: Wait for account creation
    await expect(page.locator('text=Creating your account')).toBeVisible()
    await page.waitForTimeout(2000)

    // Step 3: Email verification prompt should appear
    await expect(page.locator('text=Verify Email')).toBeVisible()
    await page.click('button:has-text("Send Code")')

    // Step 4: Enter verification code (in dev mode, code is shown)
    const codeElement = await page.locator('text=/Dev mode: Code is \\d{6}/')
    const codeText = await codeElement.textContent()
    const code = codeText?.match(/\d{6}/)?.[0]
    
    if (code) {
      await page.fill('input[placeholder="Enter 6-digit code"]', code)
      await page.click('button:has-text("Verify")')
    }

    // Step 5: Wait for zkEmail proof generation
    await expect(page.locator('text=Generating zkEmail proof')).toBeVisible()
    await expect(page.locator('[role="progressbar"]')).toBeVisible()
    
    // Wait for completion (mock takes 10 seconds)
    await page.waitForTimeout(11000)
    
    // Step 6: Verify success
    await expect(page.locator('text=Email Verified!')).toBeVisible()

    // Step 7: Create passkey
    await page.click('button:has-text("Create Passkey")')
    
    // Handle WebAuthn prompt (Playwright can mock this)
    // In real browser, user would use biometrics
    
    // Step 8: Navigate to dashboard
    await expect(page).toHaveURL(/.*dashboard/)
    await expect(page.locator('text=Devices')).toBeVisible()
  })

  test('should discover existing device on return visit', async ({ page }) => {
    // Assuming user has already registered
    
    // Click "Already logged in?" button
    await page.click('button:has-text("Already logged in?")')
    
    // Should attempt device discovery
    await expect(page.locator('text=Checking for existing device')).toBeVisible()
    
    // If device found, should authenticate
    // If not found, should show email verification
    const deviceFound = await page.locator('text=Device found').isVisible({ timeout: 3000 }).catch(() => false)
    
    if (deviceFound) {
      await expect(page).toHaveURL(/.*dashboard/)
    } else {
      await expect(page.locator('text=No existing device found')).toBeVisible()
    }
  })

  test('should manage multiple devices', async ({ page }) => {
    // Navigate to dashboard (assume authenticated)
    await page.goto('http://localhost:3001/dashboard')
    
    // Open devices section
    await page.click('summary:has-text("Devices")')
    
    // Add new device
    await page.click('button:has-text("Add Device")')
    await page.fill('input[placeholder="e.g., MacBook Pro"]', 'Test Device')
    await page.click('button:has-text("Create Passkey")')
    
    // Verify device added
    await expect(page.locator('text=Test Device')).toBeVisible()
    
    // Test rate limiting (if 5 devices exist)
    const deviceCards = await page.locator('[data-testid="device-card"]').count()
    if (deviceCards >= 5) {
      await expect(page.locator('text=reached the maximum of 5 devices')).toBeVisible()
    }
  })

  test('should revoke device access', async ({ page }) => {
    // Navigate to dashboard
    await page.goto('http://localhost:3001/dashboard')
    
    // Open devices section
    await page.click('summary:has-text("Devices")')
    
    // Find a device to revoke (not current device)
    const revokeButtons = page.locator('button[aria-label="Revoke device"]:not([disabled])')
    const count = await revokeButtons.count()
    
    if (count > 0) {
      // Click first available revoke button
      await revokeButtons.first().click()
      
      // Confirm revocation (if confirmation dialog exists)
      const confirmButton = page.locator('button:has-text("Confirm")')
      if (await confirmButton.isVisible({ timeout: 1000 })) {
        await confirmButton.click()
      }
      
      // Verify device removed
      await expect(page.locator('text=Device revoked successfully')).toBeVisible()
    }
  })

  test('should handle email verification errors gracefully', async ({ page }) => {
    // Enter invalid email
    await page.fill('input[type="email"]', 'invalid-email')
    
    // Should show validation error
    await expect(page.locator('text=Please enter a valid email')).toBeVisible()
    
    // Enter valid email
    await page.fill('input[type="email"]', testEmail)
    await page.click('button:has-text("Continue")')
    
    // Simulate network error during verification
    await page.route('**/api/email/verify', route => route.abort())
    
    await page.click('button:has-text("Send Code")')
    
    // Should show error message
    await expect(page.locator('text=Failed to send verification email')).toBeVisible()
  })
})

test.describe('Recovery Flow', () => {
  test('should add recovery wallet', async ({ page }) => {
    // Navigate to dashboard
    await page.goto('http://localhost:3001/dashboard')
    
    // Click recovery section
    await page.click('summary:has-text("Recovery")')
    
    // Click add wallet
    await page.click('button:has-text("Add wallet")')
    
    // Should navigate to recovery page
    await expect(page).toHaveURL(/.*recovery/)
    
    // Enter recovery wallet address
    const recoveryAddress = '0x1234567890123456789012345678901234567890'
    await page.fill('input[placeholder="0x..."]', recoveryAddress)
    
    // Add recovery wallet
    await page.click('button:has-text("Add Recovery Wallet")')
    
    // Verify added
    await expect(page.locator(`text=${recoveryAddress.slice(0, 10)}`)).toBeVisible()
  })
})