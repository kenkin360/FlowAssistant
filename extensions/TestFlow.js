// Test-only Flow SDK adapter. Load manually and use window.TestFlow; it does not replace window.Flow.
(function (Host) {
	'use strict';

	let Port=null;
	let PortPromise=null;
	let NextId=Math.floor(Math.random()*1000000000)+1000000000;
	const Pending=new Map();
	const DropListeners=new Set();
	const DropTargets=new Set();

	function IsRecord(Value) {
		return ((Value!==null)?(typeof Value==='object'):false);
	}

	function RequireRecord(Value, Name) {
		if (IsRecord(Value)===false) {
			throw new TypeError(Name+' must be an object');
		}
		return Value;
	}

	function RequireString(Value, Name) {
		if (typeof Value!=='string') {
			throw new TypeError(Name+' must be a string');
		}
		return Value;
	}

	function RequireNumber(Value, Name) {
		if (typeof Value!=='number') {
			throw new TypeError(Name+' must be a number');
		}
		return Value;
	}

	function Media(Value) {
		const Item=RequireRecord(Array.isArray(Value)?Value[0]:Value, 'media');
		const MimeType=Item.mimeType??Item.type??'';
		const RawType=Item.mediaType??Item.type??'image';
		const Type=typeof RawType==='string'?RawType.toLowerCase():'image';
		return {
			mediaId: RequireString(Item.mediaId??Item.id, 'mediaId'),
			base64: RequireString(Item.base64??Item.data??'', 'base64'),
			mimeType: RequireString(MimeType, 'mimeType'),
			type: Type.startsWith('video')?'video':Type.startsWith('audio')?'audio':'image',
			name: RequireString(Item.name??Item.title??Item.displayName??'', 'name')
		};
	}

	function FindTarget(Element) {
		for (let Current=Element; Current!==null; Current=Current.parentElement) {
			for (const Target of DropTargets) {
				if (Target.element===Current) {
					return Target;
				}
			}
			const Id=Current.getAttribute('data-flow-drop-target')??Current.getAttribute('data-flow-drop-zone');
			if (Id!==null) {
				return {element: Current, id: Id, onDrop: null, onHoverChange: null};
			}
		}
		return null;
	}

	let Hovered=null;

	function ClearHover() {
		if (Hovered===null) {
			return;
		}
		Hovered.element.classList.remove('flow-drop-target-active');
		if (typeof Hovered.onHoverChange==='function') {
			try {
				Hovered.onHoverChange(false);
			}
			catch (Error) {
				console.warn(Error);
			}
		}
		Hovered=null;
	}

	function OnPortMessage(Event) {
		const Data=Event.data;
		if (IsRecord(Data)===false) {
			return;
		}
		if (Data.type==='FLOW_RESPONSE') {
			const Entry=Pending.get(Data.id);
			if (Entry===undefined) {
				return;
			}
			Pending.delete(Data.id);
			if (Data.error!==undefined) {
				Entry.reject(new Error(String(Data.error)));
			}
			else {
				Entry.resolve(Data.payload);
			}
			return;
		}
		if (Data.type==='FLOW_DRAG_LEAVE') {
			ClearHover();
			return;
		}
		if (Data.type==='FLOW_DRAG_OVER') {
			if ((typeof Data.x!=='number')||(typeof Data.y!=='number')) {
				return;
			}
			const Target=FindTarget(document.elementFromPoint(Data.x, Data.y));
			if (Hovered!==Target) {
				ClearHover();
				Hovered=Target;
				if (Hovered!==null) {
					Hovered.element.classList.add('flow-drop-target-active');
					if (typeof Hovered.onHoverChange==='function') {
						try {
							Hovered.onHoverChange(true);
						}
						catch (Error) {
							console.warn(Error);
						}
					}
				}
			}
			return;
		}
		if (Data.type==='FLOW_MEDIA_DROPPED') {
			let Item;
			try {
				Item=Media(Data.media);
			}
			catch (Error) {
				console.warn(Error);
				return;
			}
			const Context={x: Data.x, y: Data.y};
			const Target=((typeof Data.x==='number')?(typeof Data.y==='number'):false)
				?FindTarget(document.elementFromPoint(Data.x, Data.y)):null;
			if (Target!==null) {
				Context.targetId=Target.id;
				if (typeof Target.onDrop==='function') {
					try {
						Target.onDrop(Item, Context);
					}
					catch (Error) {
						console.warn(Error);
					}
				}
			}
			for (const Listener of DropListeners) {
				try {
					Listener(Item, Context);
				}
				catch (Error) {
					console.warn(Error);
				}
			}
			ClearHover();
		}
	}

	function Connect() {
		if (Port!==null) {
			return Promise.resolve(Port);
		}
		if (PortPromise!==null) {
			return PortPromise;
		}
		PortPromise=new Promise((Resolve, Reject) => {
			const Timeout=setTimeout(() => {
				Host.removeEventListener('flow_port_ready', Ready);
				PortPromise=null;
				Reject(new Error('FLOW_PORT was not provided by the host'));
			}, 10000);
			function Ready() {
				const Found=Host.FLOW_PORT;
				if ((Found===undefined)||(Found===null)) {
					return;
				}
				clearTimeout(Timeout);
				Host.removeEventListener('flow_port_ready', Ready);
				Port=Found;
				Port.addEventListener('message', OnPortMessage);
				Port.start();
				Resolve(Port);
			}
			Host.addEventListener('flow_port_ready', Ready);
			Ready();
		});
		return PortPromise;
	}

	function Request(Type, Payload) {
		return Connect().then((Connected) => new Promise((Resolve, Reject) => {
			const Id=++NextId;
			Pending.set(Id, {resolve: Resolve, reject: Reject});
			try {
				Connected.postMessage({type: Type, payload: Payload??{}, id: Id});
			}
			catch (Error) {
				Pending.delete(Id);
				Reject(Error);
			}
		}));
	}

	function Generate(Value) {
		const Result=RequireRecord(Value, 'generation');
		return {
			mediaId: RequireString(Result.mediaId, 'mediaId'),
			base64: RequireString(Result.base64, 'base64'),
			mimeType: RequireString(Result.mimeType, 'mimeType')
		};
	}

	const TestFlow={
		media: {
			select(Options) {
				const Input=typeof Options==='string'?{id: Options}:Options??{};
				return Request('FLOW_SELECT_MEDIA', {
					preSelectId: Input.id,
					filter: Input.filter??'all'
				}).then((Result) => ((Result===null)||(Result===undefined))?null:Media(Result));
			},
			selectMultiple(Options) {
				const Input=typeof Options==='number'?{maxCount: Options}:Options??{};
				return Request('FLOW_SELECT_MEDIA_MULTI', {
					maxCount: Input.maxCount,
					filter: Input.filter??'all',
					preSelectedIds: Input.preSelectedIds
				}).then((Result) => {
					if ((Result===null)||(Result===undefined)) {
						return [];
					}
					return (Array.isArray(Result)?Result:[Result]).map(Media);
				});
			},
			getBase64(Options) {
				return Request('FLOW_MEDIA_GET_BASE64', {mediaId: Options.mediaId}).then((Value) => {
					const Result=RequireRecord(Value, 'base64 result');
					return {
						base64: RequireString(Result.base64, 'base64'),
						mimeType: RequireString(Result.mimeType, 'mimeType')
					};
				});
			},
			onDrop(Callback) {
				DropListeners.add(Callback);
				return () => DropListeners.delete(Callback);
			},
			registerDropTarget(Options) {
				const Target={element: Options.element, id: Options.id, onDrop: Options.onDrop, onHoverChange: Options.onHoverChange};
				DropTargets.add(Target);
				return () => DropTargets.delete(Target);
			}
		},
		save(Options) {
			return Request('FLOW_SAVE', {
				base64: Options.base64,
				mimeType: Options.mimeType,
				name: Options.name??'Mini-app output'
			}).then((Value) => ({mediaId: RequireString(RequireRecord(Value, 'save result').id, 'id')}));
		},
		upload(Options) {
			return Request('FLOW_UPLOAD', {
				base64: Options.base64,
				mimeType: Options.mimeType,
				name: Options.name??'Mini-app output'
			}).then((Value) => ({mediaId: RequireString(RequireRecord(Value, 'upload result').id, 'id')}));
		},
		download(Options) {
			return Request('FLOW_DOWNLOAD', {
				base64: Options.base64,
				mimeType: Options.mimeType,
				filename: Options.filename
			}).then(() => ({isSuccess: true}));
		},
		generate: {
			image(Options) {
				return Request('FLOW_GEN_IMAGE', {
					prompt: Options.prompt,
					modelDisplayName: Options.modelDisplayName,
					referenceImageMediaIds: Options.referenceImageMediaIds,
					aspectRatio: Options.aspectRatio??'16:9'
				}).then(Generate);
			},
			video(Options) {
				return Request('FLOW_GEN_VIDEO', {
					prompt: Options.prompt,
					modelDisplayName: Options.modelDisplayName,
					firstFrameImageMediaId: Options.firstFrameImageMediaId,
					lastFrameImageMediaId: Options.lastFrameImageMediaId,
					referenceImageMediaIds: Options.referenceImageMediaIds,
					sourceVideoMediaId: Options.sourceVideoMediaId,
					sourceVideoMode: Options.sourceVideoMode,
					audioReferenceMediaIds: Options.audioReferenceMediaIds,
					aspectRatio: Options.aspectRatio??'16:9',
					durationSeconds: Options.durationSeconds,
					resolution: Options.resolution
				}).then(Generate);
			},
			text(PromptOrOptions, Options) {
				const Input=typeof PromptOrOptions==='string'?Options??{}:PromptOrOptions??{};
				return Request('FLOW_GEN_TEXT', {
					prompt: typeof PromptOrOptions==='string'?PromptOrOptions:Input.prompt??'',
					systemInstruction: Input.systemInstruction,
					thinkingLevel: Input.thinkingLevel,
					images: Input.images,
					videos: Input.videos,
					audios: Input.audios
				}).then((Value) => ({text: RequireString(RequireRecord(Value, 'text result').text, 'text')}));
			}
		},
		camera: {
			capture(Options) {
				return Request('FLOW_CAPTURE_CAMERA', {facingMode: Options?.facingMode??'user'}).then((Value) => {
					const Result=RequireRecord(Value, 'camera result');
					return {
						base64: RequireString(Result.base64, 'base64'),
						mimeType: RequireString(Result.mimeType, 'mimeType'),
						width: RequireNumber(Result.width, 'width'),
						height: RequireNumber(Result.height, 'height')
					};
				});
			},
			stream(Options) {
				return Request('FLOW_CAMERA_STREAM_START', {
					facingMode: Options?.facingMode??'user',
					frameRate: Options?.frameRate??30,
					resolution: Options?.resolution??'medium'
				}).then((Value) => {
					const Result=RequireRecord(Value, 'stream result');
					const StreamId=RequireString(Result.streamId, 'streamId');
					let Callback=null;
					function OnFrame(Event) {
						if ((Host.FLOW_PARENT_ORIGIN!==undefined)?(Event.origin!==Host.FLOW_PARENT_ORIGIN):false) {
							return;
						}
						const Data=Event.data;
						if ((IsRecord(Data)===false)||(Data.type!=='FLOW_CAMERA_FRAME')||(Data.streamId!==StreamId)) {
							return;
						}
						if (Data.isStopped===true) {
							Host.removeEventListener('message', OnFrame);
							return;
						}
						if (Callback!==null) {
							Callback({
								bitmap: Data.bitmap,
								width: RequireNumber(Data.width, 'width'),
								height: RequireNumber(Data.height, 'height'),
								timestamp: RequireNumber(Data.timestamp, 'timestamp')
							});
						}
					}
					Host.addEventListener('message', OnFrame);
					return {
						width: RequireNumber(Result.width, 'width'),
						height: RequireNumber(Result.height, 'height'),
						onFrame(NewCallback) {
							Callback=NewCallback;
						},
						stop() {
							Callback=null;
							Host.removeEventListener('message', OnFrame);
							return Request('FLOW_CAMERA_STREAM_STOP', {streamId: StreamId});
						}
					};
				});
			}
		},
		microphone: {
			record(Options) {
				return Request('FLOW_RECORD_MIC', {durationMs: Options?.durationMs??5000}).then((Value) => {
					const Result=RequireRecord(Value, 'microphone result');
					return {
						base64: RequireString(Result.base64, 'base64'),
						mimeType: RequireString(Result.mimeType, 'mimeType'),
						durationMs: RequireNumber(Result.durationMs, 'durationMs')
					};
				});
			}
		},
		storage: {
			getItem(Key) {
				return Request('FLOW_STORAGE_GET_ITEM', {key: Key});
			},
			setItem(Key, Value) {
				return Request('FLOW_STORAGE_SET_ITEM', {key: Key, value: Value});
			},
			removeItem(Key) {
				return Request('FLOW_STORAGE_REMOVE_ITEM', {key: Key});
			},
			clear() {
				return Request('FLOW_STORAGE_CLEAR', {});
			},
			keys(Options) {
				return Request('FLOW_STORAGE_KEYS', {prefix: Options?.prefix}).then((Value) => {
					if (Array.isArray(Value)===false) {
						throw new TypeError('keys must be an array');
					}
					return Value;
				});
			}
		}
	};

	Host.TestFlow=TestFlow;
})(window);
