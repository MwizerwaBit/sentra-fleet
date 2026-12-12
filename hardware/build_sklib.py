from collections import defaultdict
from skidl import Pin, Part, Alias, SchLib, SKIDL, TEMPLATE

from skidl.pin import pin_types

SKIDL_lib_version = '0.0.1'

build = SchLib(tool=SKIDL).add_parts(*[
        Part(**{ 'name':'JST_XH_4', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'JST_XH_4'}), 'ref_prefix':'J', 'fplist':None, 'footprint':'Connector_JST:JST_XH_B4B-XH-A_1x04_P2.50mm_Vertical', 'keywords':None, 'description':'JST-XH 4-pin, polarised', 'datasheet':None, 'pins':[
            Pin(num='1',name='1',func=pin_types.PASSIVE),
            Pin(num='2',name='2',func=pin_types.PASSIVE),
            Pin(num='3',name='3',func=pin_types.PASSIVE),
            Pin(num='4',name='4',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'CN3058E', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'CN3058E'}), 'ref_prefix':'U', 'fplist':None, 'footprint':'Package_SO:SOIC-8-1EP_3.9x4.9mm_P1.27mm_EP2.29x3mm', 'keywords':None, 'description':'LiFePO4 linear charger 3.6 V', 'datasheet':None, 'pins':[
            Pin(num='1',name='TEMP',func=pin_types.PASSIVE),
            Pin(num='2',name='ISET',func=pin_types.PASSIVE),
            Pin(num='3',name='GND',func=pin_types.PASSIVE),
            Pin(num='4',name='VIN',func=pin_types.PASSIVE),
            Pin(num='5',name='BAT',func=pin_types.PASSIVE),
            Pin(num='6',name='DONE',func=pin_types.PASSIVE),
            Pin(num='7',name='CHRG',func=pin_types.PASSIVE),
            Pin(num='8',name='FB',func=pin_types.PASSIVE),
            Pin(num='9',name='PAD',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'C', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'C'}), 'ref_prefix':'C', 'fplist':None, 'footprint':'Capacitor_SMD:C_1206_3216Metric', 'keywords':None, 'description':'Ceramic capacitor 1206 X7R', 'datasheet':None, 'pins':[
            Pin(num='1',name='~',func=pin_types.PASSIVE),
            Pin(num='2',name='~',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'R', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'R'}), 'ref_prefix':'R', 'fplist':None, 'footprint':'Resistor_SMD:R_0805_2012Metric', 'keywords':None, 'description':'Resistor 0805 1%', 'datasheet':None, 'pins':[
            Pin(num='1',name='~',func=pin_types.PASSIVE),
            Pin(num='2',name='~',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'NTC', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'NTC'}), 'ref_prefix':'TH', 'fplist':None, 'footprint':'Resistor_SMD:R_0805_2012Metric', 'keywords':None, 'description':'NTC thermistor 10k B3950', 'datasheet':None, 'pins':[
            Pin(num='1',name='~',func=pin_types.PASSIVE),
            Pin(num='2',name='~',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'LED', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'LED'}), 'ref_prefix':'D', 'fplist':None, 'footprint':'LED_SMD:LED_0805_2012Metric', 'keywords':None, 'description':'LED 0805', 'datasheet':None, 'pins':[
            Pin(num='1',name='K',func=pin_types.PASSIVE),
            Pin(num='2',name='A',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'18650', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'18650'}), 'ref_prefix':'BT', 'fplist':None, 'footprint':'Battery:BatteryHolder_Keystone_1042_1x18650', 'keywords':None, 'description':'18650 holder (LiFePO4 IFR18650)', 'datasheet':None, 'pins':[
            Pin(num='1',name='+',func=pin_types.PASSIVE),
            Pin(num='2',name='-',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'MT3608', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'MT3608'}), 'ref_prefix':'U', 'fplist':None, 'footprint':'Package_TO_SOT_SMD:SOT-23-6', 'keywords':None, 'description':'2 A boost converter, 1.2 MHz', 'datasheet':None, 'pins':[
            Pin(num='1',name='SW',func=pin_types.PASSIVE),
            Pin(num='2',name='GND',func=pin_types.PASSIVE),
            Pin(num='3',name='FB',func=pin_types.PASSIVE),
            Pin(num='4',name='EN',func=pin_types.PASSIVE),
            Pin(num='5',name='IN',func=pin_types.PASSIVE),
            Pin(num='6',name='NC',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'L', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'L'}), 'ref_prefix':'L', 'fplist':None, 'footprint':'Inductor_SMD:L_7.3x7.3_H4.5', 'keywords':None, 'description':'Power inductor 7x7', 'datasheet':None, 'pins':[
            Pin(num='1',name='1',func=pin_types.PASSIVE),
            Pin(num='2',name='2',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'D_Schottky', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'D_Schottky'}), 'ref_prefix':'D', 'fplist':None, 'footprint':'Diode_SMD:D_SMA', 'keywords':None, 'description':'Schottky diode SMA', 'datasheet':None, 'pins':[
            Pin(num='1',name='K',func=pin_types.PASSIVE),
            Pin(num='2',name='A',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'NMOS', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'NMOS'}), 'ref_prefix':'Q', 'fplist':None, 'footprint':'Package_TO_SOT_SMD:SOT-23', 'keywords':None, 'description':'N-MOSFET SOT-23 logic level', 'datasheet':None, 'pins':[
            Pin(num='1',name='G',func=pin_types.PASSIVE),
            Pin(num='2',name='S',func=pin_types.PASSIVE),
            Pin(num='3',name='D',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'TestPoint', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'TestPoint'}), 'ref_prefix':'TP', 'fplist':None, 'footprint':'TestPoint:TestPoint_Pad_D1.5mm', 'keywords':None, 'description':'Test pad', 'datasheet':None, 'pins':[
            Pin(num='1',name='1',func=pin_types.PASSIVE)] }),
        Part(**{ 'name':'MountingHole', 'dest':TEMPLATE, 'tool':SKIDL, 'aliases':Alias({'MountingHole'}), 'ref_prefix':'H', 'fplist':None, 'footprint':'MountingHole:MountingHole_3.2mm_M3', 'keywords':None, 'description':'M3 mounting hole', 'datasheet':None })])