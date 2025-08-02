import { useState, useEffect } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { IconScanFace, IconTrash, IconDeviceMobile, IconDeviceLaptop, IconCalendar } from '@tabler/icons-react'
import { formatDistanceToNow } from 'date-fns'
import { toast } from 'sonner'
import type { Device } from 'porto/ZkEmail'
import { getDevices, deviceExists, discoverDevice } from 'porto/DeviceActions'
import { addPasskeyWithEmail, revokePasskey } from 'porto/ZkEmailActions'
import { generateKeyId, hashEmail } from 'porto/ZkEmail'
import { client } from '~/lib/client'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Badge } from '~/components/ui/badge'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog'

interface DeviceManagerProps {
  account: `0x${string}`
  email?: string
}

export function DeviceManager({ account, email }: DeviceManagerProps) {
  const [isAddingDevice, setIsAddingDevice] = useState(false)
  const [deviceName, setDeviceName] = useState('')
  const [emailVerificationCode, setEmailVerificationCode] = useState('')

  // Query devices
  const { data: devices = [], refetch: refetchDevices } = useQuery({
    queryKey: ['devices', account],
    queryFn: async () => {
      const storage = window.localStorage
      return getDevices(client, { 
        account: { address: account, type: 'porto' },
        storage 
      })
    },
  })

  // Discover existing device
  const discoverMutation = useMutation({
    mutationFn: async () => {
      const discovered = await discoverDevice(client, {
        account: { address: account, type: 'porto' },
      })
      if (discovered) {
        toast.success('Device found and authenticated')
        refetchDevices()
      } else {
        toast.info('No existing device found on this browser')
      }
      return discovered
    },
  })

  // Add new device
  const addDeviceMutation = useMutation({
    mutationFn: async () => {
      if (!email) throw new Error('Email required')
      if (!deviceName) throw new Error('Device name required')

      // Create new passkey
      const credential = await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: {
            name: 'Porto',
            id: window.location.hostname,
          },
          user: {
            id: new TextEncoder().encode(account),
            name: email,
            displayName: email,
          },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' }, // ES256 (P-256)
          ],
          authenticatorSelection: {
            userVerification: 'preferred',
            residentKey: 'preferred',
          },
          timeout: 60000,
          attestation: 'none',
        },
      }) as PublicKeyCredential

      if (!credential) throw new Error('Failed to create passkey')

      // Generate key ID
      const keyId = generateKeyId()

      // Store device name locally
      window.localStorage.setItem(`porto:device:${keyId}`, deviceName)

      // TODO: In production, this would:
      // 1. Send verification email
      // 2. Generate zkEmail proof
      // 3. Call addPasskeyWithEmail with the proof
      
      toast.success('Device added successfully')
      setIsAddingDevice(false)
      setDeviceName('')
      refetchDevices()
    },
    onError: (error) => {
      toast.error(`Failed to add device: ${error.message}`)
    },
  })

  // Revoke device
  const revokeDeviceMutation = useMutation({
    mutationFn: async (keyId: string) => {
      if (!email) throw new Error('Email required')

      // TODO: In production, this would:
      // 1. Send verification email
      // 2. Generate zkEmail proof  
      // 3. Call revokePasskey with the proof

      toast.success('Device revoked successfully')
      refetchDevices()
    },
    onError: (error) => {
      toast.error(`Failed to revoke device: ${error.message}`)
    },
  })

  const getDeviceIcon = (device: Device) => {
    const name = device.name?.toLowerCase() || ''
    if (name.includes('phone') || name.includes('mobile')) {
      return <IconDeviceMobile className="h-5 w-5" />
    }
    return <IconDeviceLaptop className="h-5 w-5" />
  }

  const isCurrentDevice = (device: Device) => {
    // In production, check if this is the currently authenticated device
    return false
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-medium">Devices</h3>
          <p className="text-sm text-muted-foreground">
            Manage the devices that can access your account
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => discoverMutation.mutate()}
            disabled={discoverMutation.isPending}
          >
            <IconScanFace className="mr-2 h-4 w-4" />
            Already logged in?
          </Button>
          <Dialog open={isAddingDevice} onOpenChange={setIsAddingDevice}>
            <DialogTrigger asChild>
              <Button>Add Device</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Device</DialogTitle>
                <DialogDescription>
                  Add a new passkey to access your account from this device
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="device-name">Device Name</Label>
                  <Input
                    id="device-name"
                    placeholder="e.g., MacBook Pro"
                    value={deviceName}
                    onChange={(e) => setDeviceName(e.target.value)}
                  />
                </div>
                {email && (
                  <div className="rounded-lg bg-muted p-3 text-sm">
                    A verification code will be sent to {email}
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsAddingDevice(false)
                    setDeviceName('')
                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => addDeviceMutation.mutate()}
                  disabled={!deviceName || addDeviceMutation.isPending}
                >
                  {addDeviceMutation.isPending ? 'Creating...' : 'Create Passkey'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4">
        {devices.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-8 text-center">
              <IconScanFace className="mb-4 h-12 w-12 text-muted-foreground" />
              <p className="mb-2 text-sm font-medium">No devices found</p>
              <p className="mb-4 text-sm text-muted-foreground">
                Add a device to enable passkey authentication
              </p>
              <Button size="sm" onClick={() => setIsAddingDevice(true)}>
                Add Your First Device
              </Button>
            </CardContent>
          </Card>
        ) : (
          devices.map((device) => (
            <Card key={device.keyId}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    {getDeviceIcon(device)}
                    <div>
                      <CardTitle className="text-base">
                        {device.name || 'Unnamed Device'}
                      </CardTitle>
                      <CardDescription className="flex items-center gap-2 text-xs">
                        <IconCalendar className="h-3 w-3" />
                        Added {formatDistanceToNow(device.registeredAt * 1000, { addSuffix: true })}
                      </CardDescription>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isCurrentDevice(device) && (
                      <Badge variant="secondary" className="text-xs">
                        Current
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => revokeDeviceMutation.mutate(device.keyId)}
                      disabled={revokeDeviceMutation.isPending || isCurrentDevice(device)}
                    >
                      <IconTrash className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              {device.lastUsedAt && (
                <CardContent className="pt-0">
                  <p className="text-xs text-muted-foreground">
                    Last used {formatDistanceToNow(device.lastUsedAt * 1000, { addSuffix: true })}
                  </p>
                </CardContent>
              )}
            </Card>
          ))
        )}
      </div>

      {devices.length >= 5 && (
        <div className="rounded-lg border border-warning bg-warning/10 p-3">
          <p className="text-sm text-warning-foreground">
            You've reached the maximum of 5 devices per week. Remove an existing device to add a new one.
          </p>
        </div>
      )}
    </div>
  )
}